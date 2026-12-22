"use client";

import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  useReducedMotion,
} from "motion/react";
import * as m from "motion/react-m";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import {
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetFocus,
  type UseFormSetValue,
  useFieldArray,
  useWatch,
} from "react-hook-form";
import { ROUTES } from "@/lib/api-routes";
import {
  DEFAULT_ELECTRONIC_ADDRESS_SCHEME,
  ELECTRONIC_ADDRESS_SCHEMES,
} from "@/lib/einvoice/electronic-address";
import { DEFAULT_TAX_TREATMENT, documentChargesVat } from "@/lib/tax-treatment";
import { DEFAULT_UNIT_CODE, isUnitCode, UNIT_CODES } from "@/lib/units";
import { vatIdErrorMessage } from "@/lib/vat-id";
import {
  type Company,
  electronicAddressErrorMessage,
  type Invoice,
} from "@/lib/zod-schema";
import AutoCompleteInput from "./AutoCompleteInput";
import { CountrySelect } from "./CountrySelect";
import Input from "./Input";
import { SelectField } from "./SelectField";

type Product = {
  description: string;
  quantity: number;
  /** The unit of the most recent position with this description, if it had one. */
  unitCode?: string | null;
  unitPrice: number;
  taxRate?: number | null | undefined;
};

/**
 * The rate a new position starts with. A company that does not charge VAT has
 * none: its documents must never show a rate, and the server drops a stray one.
 */
export const defaultItemTaxRate = (company?: Company | null) =>
  company?.isSubjectToVAT ? (company.firstTaxRate ?? 19) : null;

type InvoiceFieldsProps = {
  control: Control<Invoice>;
  register: UseFormRegister<Invoice>;
  errors: FieldErrors<Invoice>;
  setValue: UseFormSetValue<Invoice>;
  setFocus: UseFormSetFocus<Invoice>;
  company?: Company | null;
  canSendEmail: boolean;
};

/**
 * The editable body of an invoice: the customer block and the positions.
 *
 * Shared by the creation page and the draft edit modal
 * (docs/rechnungskorrektur.md §5), so the two cannot drift apart. The payment
 * block and the submit button belong to the caller.
 */
export function InvoiceFields({
  control,
  register,
  errors,
  setValue,
  setFocus,
  company,
  canSendEmail,
}: InvoiceFieldsProps) {
  const t = useTranslations("invoice");
  const prefersReducedMotion = useReducedMotion();
  const deleteButtonsRef = useRef<(HTMLButtonElement | null)[]>([]);

  // The electronic address only matters for a business customer, so the fields
  // stay hidden while the checkbox is off, like the VAT rates of a company.
  const isBusinessCustomer =
    useWatch({ control, name: "customerIsBusiness" }) ?? true;

  // The chosen scheme decides what the electronic address has to look like, so
  // its message is derived from the values as they change: a routing scheme
  // makes the field required right away and a wrong shape is reported at once.
  const addressScheme =
    useWatch({ control, name: "customerElectronicAddressScheme" }) ??
    DEFAULT_ELECTRONIC_ADDRESS_SCHEME;
  const addressValue = useWatch({
    control,
    name: "customerElectronicAddress",
  });
  const addressError = electronicAddressErrorMessage(
    addressValue,
    addressScheme,
  );

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  // §13b UStG is a per-document switch, offered only where it can apply: a
  // company that charges VAT billing a business customer. BT-48 is required
  // once it is on, and its message updates while the user types.
  const taxTreatment =
    useWatch({ control, name: "taxTreatment" }) ?? DEFAULT_TAX_TREATMENT;
  const reverseCharge = taxTreatment === "REVERSE_CHARGE";
  const customerVatId = useWatch({ control, name: "customerVatId" });
  const vatIdError = vatIdErrorMessage(customerVatId, {
    required: reverseCharge,
  });

  const withVatCompany = company?.isSubjectToVAT ?? false;
  const chargesVat = documentChargesVat(withVatCompany, taxTreatment);
  const firstTaxRate = Number(company?.firstTaxRate ?? "0");
  const secondTaxRate = Number(company?.secondTaxRate ?? "0");

  // The switch disappears when the customer turns out to be private; a stale
  // REVERSE_CHARGE would otherwise block the submit on a hidden field.
  useEffect(() => {
    if (!company || reverseCharge === false) return;
    if (!company.isSubjectToVAT || !isBusinessCustomer) {
      setValue("taxTreatment", DEFAULT_TAX_TREATMENT, { shouldDirty: true });
    }
  }, [company, isBusinessCustomer, reverseCharge, setValue]);

  const handleCustomerSelect = (customer: Invoice) => {
    setValue("sellerIdentifier", customer.sellerIdentifier ?? "");
    setValue("customerName", customer.customerName);
    setValue("customerStreet", customer.customerStreet);
    setValue("customerHouseNumber", customer.customerHouseNumber);
    setValue(
      "customerAddressSupplement",
      customer.customerAddressSupplement ?? "",
    );
    setValue("customerCity", customer.customerCity);
    setValue("customerZipCode", customer.customerZipCode);
    setValue("customerCountry", customer.customerCountry);
    setValue("customerEmail", customer.customerEmail);
    setValue("customerPhone", customer.customerPhone);
    setValue("customerIsBusiness", customer.customerIsBusiness ?? true);
    setValue("customerVatId", customer.customerVatId ?? "");
    setValue(
      "customerElectronicAddressScheme",
      customer.customerElectronicAddressScheme ??
        DEFAULT_ELECTRONIC_ADDRESS_SCHEME,
    );
    setValue(
      "customerElectronicAddress",
      customer.customerElectronicAddress ?? "",
    );
  };

  // Own border only without the e-invoice switch; inside the customer card the
  // block is one more grid child.
  const reverseChargeBlock = withVatCompany ? (
    <div
      className={`col-span-2 ${
        company?.eInvoiceEnabled
          ? ""
          : "rounded border border-gray-300 p-3 dark:border-gray-700"
      }`}
    >
      <label className="flex cursor-pointer items-center gap-2">
        <input
          id="taxTreatment"
          type="checkbox"
          className="h-4 w-4"
          checked={reverseCharge}
          onChange={(event) =>
            setValue(
              "taxTreatment",
              event.target.checked ? "REVERSE_CHARGE" : "STANDARD",
              { shouldDirty: true },
            )
          }
          aria-describedby="taxTreatment-hint"
        />
        <span>{t("reverseCharge")}</span>
      </label>
      <p
        id="taxTreatment-hint"
        className="mt-1 text-sm text-gray-600 dark:text-gray-300"
      >
        {t("reverseChargeHint")}
      </p>
    </div>
  ) : null;

  return (
    <>
      <h3 className="text-lg font-semibold">{t("customerInfo")}</h3>

      <div className="grid grid-cols-2 gap-3">
        <AutoCompleteInput
          name="customerName"
          label={t("customerName")}
          className="col-span-2"
          register={register}
          errors={errors}
          fetchUrl={ROUTES.CUSTOMERS_SEARCH("customers")}
          setValue={setValue}
          onSelect={handleCustomerSelect}
          displayKey="customerName"
          control={control}
        />
        <Input
          name="customerStreet"
          label={t("street")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
        />
        <Input
          name="customerHouseNumber"
          label={t("houseNumber")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
        />
        <Input
          name="customerAddressSupplement"
          label={t("addressSupplement")}
          className="col-span-2"
          register={register}
          errors={errors}
        />
        <Input
          name="customerZipCode"
          label={t("zip")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
        />
        <Input
          name="customerCity"
          label={t("city")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
        />
        <CountrySelect
          name="customerCountry"
          label={t("country")}
          control={control}
          setValue={setValue}
          errors={errors}
          className="col-span-2"
        />
        <Input
          name="customerPhone"
          type="phone"
          label={t("phoneOptional")}
          className="col-span-2 sm:col-span-1"
          setValue={setValue}
          register={register}
          errors={errors}
        />
        <Input
          name="customerEmail"
          label={canSendEmail ? t("email") : t("emailOptional")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
          type="email"
        />
        <Input
          name="buyerReference"
          label={t("buyerReference")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
        />
        <Input
          name="serviceDate"
          type="date"
          label={t("serviceDate")}
          className="col-span-2 sm:col-span-1"
          register={register}
          errors={errors}
          hint={t("serviceDateHint")}
        />
      </div>

      {company?.eInvoiceEnabled ? (
        <div className="rounded border border-gray-300 p-3 dark:border-gray-700">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              id="customerIsBusiness"
              type="checkbox"
              className="h-4 w-4"
              {...register("customerIsBusiness")}
              aria-controls="customer-electronic-address-fields"
              aria-expanded={isBusinessCustomer}
              aria-describedby="customerIsBusiness-hint"
            />
            <span>{t("customerIsBusiness")}</span>
          </label>
          <p
            id="customerIsBusiness-hint"
            className="mt-1 text-sm text-gray-600 dark:text-gray-300"
          >
            {t("customerIsBusinessHint")}
          </p>
          <LazyMotion features={domAnimation}>
            <AnimatePresence initial={false}>
              {isBusinessCustomer && (
                <m.div
                  id="customer-electronic-address-fields"
                  key="customer-electronic-address-fields"
                  className="mt-3 grid grid-cols-2 gap-3"
                  aria-live="polite"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.3, ease: "easeInOut" }
                  }
                >
                  <Input
                    name="customerElectronicAddress"
                    label={t(
                      addressScheme === DEFAULT_ELECTRONIC_ADDRESS_SCHEME
                        ? "electronicAddressOptional"
                        : "electronicAddressRequired",
                    )}
                    className="col-span-2 sm:col-span-1"
                    register={register}
                    errors={errors}
                    // The hint explains the empty default ("email, as
                    // before"), which only the email scheme allows.
                    hint={
                      addressScheme === DEFAULT_ELECTRONIC_ADDRESS_SCHEME
                        ? t("electronicAddressHint")
                        : undefined
                    }
                    errorMessage={addressError ?? ""}
                  />
                  <SelectField
                    name="customerElectronicAddressScheme"
                    label={t("electronicAddressScheme")}
                    className="col-span-2 sm:col-span-1"
                    options={ELECTRONIC_ADDRESS_SCHEMES.map((scheme) => ({
                      label: t(`electronicAddressSchemes.${scheme}`),
                      value: scheme,
                    }))}
                    register={register}
                    errors={errors}
                  />
                  <Input
                    name="sellerIdentifier"
                    label={t("sellerIdentifier")}
                    className="col-span-2 sm:col-span-1"
                    register={register}
                    errors={errors}
                    hint={t("sellerIdentifierHint")}
                  />
                  <Input
                    name="customerVatId"
                    label={t(
                      reverseCharge
                        ? "customerVatIdRequired"
                        : "customerVatIdOptional",
                    )}
                    className="col-span-2 sm:col-span-1"
                    register={register}
                    errors={errors}
                    hint={t("customerVatIdHint")}
                    errorMessage={vatIdError ?? ""}
                  />
                  {reverseChargeBlock}
                </m.div>
              )}
            </AnimatePresence>
          </LazyMotion>
        </div>
      ) : (
        // BT-48 and §13b apply to a paper invoice too, so the VAT fields stay
        // when the company does not issue e-invoices.
        isBusinessCustomer && (
          <div className="grid grid-cols-2 gap-3">
            <Input
              name="customerVatId"
              label={t(
                reverseCharge
                  ? "customerVatIdRequired"
                  : "customerVatIdOptional",
              )}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
              hint={t("customerVatIdHint")}
              errorMessage={vatIdError ?? ""}
            />
            {reverseChargeBlock}
          </div>
        )
      )}

      {/* Items */}
      <h3 className="text-lg font-semibold">{t("items")}</h3>
      {fields.map((field, idx) => (
        <div
          key={field.id}
          className="rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-700 dark:bg-gray-950"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-gray-600 dark:text-gray-400">
              {t("position", { number: idx + 1 })}
            </span>
            <button
              ref={(el) => {
                deleteButtonsRef.current[idx] = el;
              }}
              aria-label={t("removeItemAt", { number: idx + 1 })}
              title={t("removeItemAt", { number: idx + 1 })}
              type="button"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded border bg-red-600 font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={fields.length === 1}
              onClick={() => {
                const willBeSingleItem = fields.length === 2;
                const indexToFocus = idx > 0 ? idx - 1 : 0;

                remove(idx);
                setTimeout(() => {
                  if (willBeSingleItem) {
                    setFocus(`items.0.description`);
                  } else {
                    deleteButtonsRef.current[indexToFocus]?.focus();
                  }
                }, 0);
              }}
            >
              ✕
            </button>
          </div>
          <AutoCompleteInput
            bgWhite
            name={`items.${idx}.description`}
            label={t("description")}
            register={register}
            errors={errors}
            fetchUrl={ROUTES.CUSTOMERS_SEARCH("products")}
            setValue={setValue}
            control={control}
            displayKey="description"
            onSelect={(product: Product) => {
              setValue(`items.${idx}.unitPrice`, product.unitPrice);
              // A description that was always billed in hours should come back
              // as hours, not fall back to pieces. Anything the unit list does
              // not know is ignored rather than pushed into the select.
              if (product.unitCode && isUnitCode(product.unitCode)) {
                setValue(`items.${idx}.unitCode`, product.unitCode);
              }
              if (chargesVat && product.taxRate != null) {
                setValue(`items.${idx}.taxRate`, product.taxRate);
              }
            }}
          />
          <div
            className={`mt-3 grid grid-cols-2 gap-2 ${
              chargesVat ? "sm:grid-cols-4" : "sm:grid-cols-3"
            }`}
          >
            <Input
              bgWhite
              name={`items.${idx}.quantity`}
              type="number"
              label={t("quantity")}
              register={register}
              errors={errors}
            />
            <SelectField
              name={`items.${idx}.unitCode`}
              label={t("unit")}
              options={UNIT_CODES.map((code) => ({
                label: t(`units.${code}`),
                value: code,
              }))}
              register={register}
              errors={errors}
              bgWhite
            />
            {chargesVat && (
              <SelectField
                name={`items.${idx}.taxRate`}
                label={t("taxRate")}
                options={[
                  { label: `${firstTaxRate}%`, value: firstTaxRate },
                  { label: `${secondTaxRate}%`, value: secondTaxRate },
                  { label: "0%", value: 0 },
                ]}
                register={register}
                errors={errors}
                setValueAs={(v) => (v === "" ? null : Number(v))}
                bgWhite
              />
            )}
            <Input
              bgWhite
              className={chargesVat ? undefined : "col-span-2 sm:col-span-1"}
              name={`items.${idx}.unitPrice`}
              inputMode="decimal"
              step="0.01"
              type="number"
              label={t("price")}
              register={register}
              errors={errors}
            />
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() =>
          append({
            description: "",
            quantity: 1,
            unitCode: DEFAULT_UNIT_CODE,
            unitPrice: 0,
            taxRate: defaultItemTaxRate(company),
          })
        }
        className="my-2 cursor-pointer rounded bg-gray-200 px-3 py-1 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-800"
      >
        {t("addItem")}
      </button>
    </>
  );
}
