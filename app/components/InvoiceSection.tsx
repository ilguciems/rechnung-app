"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { useAuth, useCompany, useCreateInvoice, useMailStatus } from "@/hooks";
import { DEFAULT_COUNTRY } from "@/lib/countries";
import { DEFAULT_ELECTRONIC_ADDRESS_SCHEME } from "@/lib/einvoice/electronic-address";
import {
  PAYMENT_METHOD_LABEL_KEYS,
  PAYMENT_METHODS,
} from "@/lib/payment-methods";
import { DEFAULT_TAX_TREATMENT } from "@/lib/tax-treatment";
import { DEFAULT_UNIT_CODE } from "@/lib/units";
import { type Company, type Invoice, invoiceSchemaFor } from "@/lib/zod-schema";
import EmailSettingHint from "./EmailSettingHint";
import { defaultItemTaxRate, InvoiceFields } from "./InvoiceFields";
import { SelectField } from "./SelectField";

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
  customerElectronicAddress: "",
  customerElectronicAddressScheme: DEFAULT_ELECTRONIC_ADDRESS_SCHEME,
  sellerIdentifier: "",
  customerVatId: "",
  taxTreatment: DEFAULT_TAX_TREATMENT,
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

  const createInvoice = useCreateInvoice(() =>
    reset(defaultInvoiceValues(company)),
  );

  const paidAtIssue = watch("paidAtIssue");

  const onSubmit = (data: Invoice) => {
    const payload = { ...data };

    // The e-invoice fields are only shown while the e-invoice switch is on;
    // without the block their blank defaults must not wipe what the customer
    // master holds.
    if (!company?.eInvoiceEnabled) {
      delete payload.customerElectronicAddress;
      delete payload.customerElectronicAddressScheme;
      delete payload.sellerIdentifier;
    }

    createInvoice.mutate(payload);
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
        <InvoiceFields
          control={control}
          register={register}
          errors={errors}
          setValue={setValue}
          setFocus={setFocus}
          company={company}
          canSendEmail={canSendEmail}
        />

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
