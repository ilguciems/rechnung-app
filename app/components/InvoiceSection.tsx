"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useAuth, useCompany, useCreateInvoice, useMailStatus } from "@/hooks";
import { ROUTES } from "@/lib/api-routes";
import { DEFAULT_COUNTRY } from "@/lib/countries";
import {
  PAYMENT_METHOD_LABEL_KEYS,
  PAYMENT_METHODS,
} from "@/lib/payment-methods";
import { DEFAULT_UNIT_CODE, isUnitCode, UNIT_CODES } from "@/lib/units";
import { type Company, type Invoice, invoiceSchemaFor } from "@/lib/zod-schema";
import AutoCompleteInput from "./AutoCompleteInput";
import { CountrySelect } from "./CountrySelect";
import EmailSettingHint from "./EmailSettingHint";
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
const defaultItemTaxRate = (company?: Company | null) =>
  company?.isSubjectToVAT ? (company.firstTaxRate ?? 19) : null;

/**
 * A blank invoice form. The customer checkbox starts from the company's
 * customer base; once e-invoicing is on, a private customer is chosen there
 * with one click.
 */
const defaultInvoiceValues = (company?: Company | null): Partial<Invoice> => ({
  customerName: "",
  customerStreet: "",
  customerHouseNumber: "",
  customerAddressSupplement: "",
  customerCity: "",
  customerZipCode: "",
  customerCountry: DEFAULT_COUNTRY,
  customerEmail: "",
  buyerReference: "",
  customerPhone: "",
  customerIsBusiness: company?.defaultCustomerIsBusiness ?? true,
  paidAtIssue: false,
  paymentMethod: "",
  items: [
    {
      description: "",
      quantity: 1,
      unitCode: DEFAULT_UNIT_CODE,
      unitPrice: "" as unknown as number,
      taxRate: defaultItemTaxRate(company),
    },
  ],
});

export default function InvoiceSection() {
  const t = useTranslations("invoice");
  const { data: company } = useCompany();
  const { isOrgAdmin, orgRole, orgId } = useAuth();
  const { data: mailStatus, isLoading: isMailStatusLoading } = useMailStatus();

  const invoiceFormRef = useRef<HTMLDivElement | null>(null);
  const deleteButtonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const canSendEmail = mailStatus?.canSendEmail ?? false;

  const invoiceSchema = useMemo(
    () => invoiceSchemaFor(canSendEmail, t("emailRequired")),
    [canSendEmail, t],
  );

  useEffect(() => {
    if (company) {
      const timer = setTimeout(() => {
        invoiceFormRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [company]);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
    reset,
    setValue,
    setFocus,
    watch,
  } = useForm<Invoice>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: defaultInvoiceValues(),
  });

  useEffect(() => {
    if (!company) return;

    reset(defaultInvoiceValues(company));
  }, [company, reset]);

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const createInvoice = useCreateInvoice(() =>
    reset(defaultInvoiceValues(company)),
  );

  const paidAtIssue = watch("paidAtIssue");

  const onSubmit = (data: Invoice) => {
    createInvoice.mutate(data);
  };

  const withVat = company?.isSubjectToVAT ?? false;
  const firstTaxRate = Number(company?.firstTaxRate ?? "0");
  const secondTaxRate = Number(company?.secondTaxRate ?? "0");

  const handleCustomerSelect = (customer: Invoice) => {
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
  };

  /* 
  When creating a new company, the user automatically becomes the organization admin, 
  but orgRole is not yet set by the hook during the first rendering,
  so orgRole is set to null and isOrgAdmin is set to false.
  In all other cases, the role is always present at the time of rendering.
  */
  const canEdit = !orgRole || isOrgAdmin; //TODO: probably a better way to do this

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="py-6" ref={invoiceFormRef} />
      <div className="space-y-4 rounded-xl bg-gray-100 p-4 shadow dark:bg-gray-950 dark:text-white">
        {!canSendEmail && isOrgAdmin && !isMailStatusLoading && (
          <EmailSettingHint id={orgId} />
        )}
        <div className="flex flex-col justify-between gap-3 pt-3 sm:flex-row">
          <h2 className="order-last text-xl font-semibold sm:order-first">
            {t("newTitle")}
          </h2>
          <button
            type="button"
            className="underline hover:cursor-pointer hover:decoration-0"
            onClick={() => scrollTo({ top: 0, behavior: "smooth" })}
          >
            <span className="flex">
              {canEdit ? t("editCompany") : t("viewCompany")}
              <ArrowUp className="ml-1" />
            </span>
          </button>
        </div>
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

        {company?.eInvoiceEnabled && (
          <div className="rounded border border-gray-300 p-3 dark:border-gray-700">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4"
                {...register("customerIsBusiness")}
              />
              <span>{t("customerIsBusiness")}</span>
            </label>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("customerIsBusinessHint")}
            </p>
          </div>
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
                if (withVat && product.taxRate != null) {
                  setValue(`items.${idx}.taxRate`, product.taxRate);
                }
              }}
            />
            <div
              className={`mt-3 grid grid-cols-2 gap-2 ${
                withVat ? "sm:grid-cols-4" : "sm:grid-cols-3"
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
              {withVat && (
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
                className={withVat ? undefined : "col-span-2 sm:col-span-1"}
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

        <div className="rounded border border-gray-300 p-3 dark:border-gray-700">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4"
              {...register("paidAtIssue")}
            />
            <span>{t("paidAtIssue")}</span>
          </label>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("paidAtIssueHint")}
          </p>
          {paidAtIssue && (
            <SelectField
              name="paymentMethod"
              label={t("paymentMethod")}
              className="mt-3"
              register={register}
              errors={errors}
              options={[
                { label: t("paymentMethodPlaceholder"), value: "" },
                ...PAYMENT_METHODS.map((method) => ({
                  label: t(
                    `paymentMethods.${PAYMENT_METHOD_LABEL_KEYS[method]}`,
                  ),
                  value: method,
                })),
              ]}
            />
          )}
        </div>

        <button
          type="submit"
          className="mt-4 block w-full cursor-pointer rounded bg-blue-600 py-2 text-white hover:bg-blue-700"
          disabled={createInvoice.isPending}
        >
          {createInvoice.isPending ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}
