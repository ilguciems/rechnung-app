"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import {
  type InvoicePreviewData,
  useCompany,
  useInvoicePreview,
  useUpdateInvoice,
} from "@/hooks";
import {
  DEFAULT_ELECTRONIC_ADDRESS_SCHEME,
  isElectronicAddressScheme,
} from "@/lib/einvoice/electronic-address";
import { isTaxTreatment } from "@/lib/tax-treatment";
import { DEFAULT_UNIT_CODE, isUnitCode } from "@/lib/units";
import { type Company, type Invoice, invoiceSchemaFor } from "@/lib/zod-schema";
import { InvoiceFields } from "../../InvoiceFields";
import type { Invoice as InvoiceListItem } from "../helpers";

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Prefill of the edit form from the frozen invoice. Kept out of `InvoiceSection`
 * on purpose: here `createdAt`, the number and the delivery channel are not
 * editable and must not come from form defaults.
 */
const toDefaults = (
  preview: InvoicePreviewData,
  company?: Company | null,
): Invoice => ({
  customerName: preview.customerName,
  customerStreet: preview.customerStreet,
  customerHouseNumber: preview.customerHouseNumber,
  customerAddressSupplement: preview.customerAddressSupplement ?? "",
  customerCity: preview.customerCity,
  customerZipCode: preview.customerZipCode,
  customerCountry: preview.customerCountry,
  customerEmail: preview.customerEmail ?? "",
  customerPhone: preview.customerPhone ?? "",
  buyerReference: preview.buyerReference ?? "",
  serviceDate: preview.serviceDate ? preview.serviceDate.slice(0, 10) : "",
  customerIsBusiness:
    preview.customerIsBusiness ?? company?.defaultCustomerIsBusiness ?? true,
  customerElectronicAddress: preview.customerElectronicAddress ?? "",
  customerElectronicAddressScheme: isElectronicAddressScheme(
    preview.customerElectronicAddressScheme,
  )
    ? preview.customerElectronicAddressScheme
    : DEFAULT_ELECTRONIC_ADDRESS_SCHEME,
  sellerIdentifier: preview.sellerIdentifier ?? "",
  customerVatId: preview.customerVatId ?? "",
  taxTreatment: isTaxTreatment(preview.taxTreatment)
    ? preview.taxTreatment
    : "STANDARD",
  paidAtIssue: false,
  paymentMethod: "",
  items: preview.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitCode: isUnitCode(item.unitCode) ? item.unitCode : DEFAULT_UNIT_CODE,
    unitPrice: item.unitPrice,
    taxRate:
      item.taxRate ??
      (company?.isSubjectToVAT ? (company.firstTaxRate ?? 19) : null),
  })),
});

function DraftEditForm({
  preview,
  onClose,
}: {
  preview: InvoicePreviewData;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.edit");
  const tInvoice = useTranslations("invoice");
  const { data: company } = useCompany();
  const requiresEmail = preview.deliveryMethod === "EMAIL";

  const schema = useMemo(
    () => invoiceSchemaFor(requiresEmail, tInvoice("emailRequired")),
    [requiresEmail, tInvoice],
  );

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
    setValue,
    setFocus,
  } = useForm<Invoice>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(preview, company),
  });

  const updateInvoice = useUpdateInvoice(preview.id, onClose);

  const onSubmit = (data: Invoice) => {
    const payload = { ...data };

    // Same rule as on creation: the e-invoice fields are only shown while the
    // e-invoice switch is on, and a hidden field must not wipe the master.
    if (!company?.eInvoiceEnabled) {
      delete payload.customerElectronicAddress;
      delete payload.customerElectronicAddressScheme;
      delete payload.sellerIdentifier;
    }

    updateInvoice.mutate(payload);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <InvoiceFields
        control={control}
        register={register}
        errors={errors}
        setValue={setValue}
        setFocus={setFocus}
        company={company}
        canSendEmail={requiresEmail}
      />
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={updateInvoice.isPending}
          className="cursor-pointer px-4 py-2 text-xs font-bold text-slate-500 transition-colors hover:text-black disabled:cursor-not-allowed dark:text-gray-400 dark:hover:text-gray-100"
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          disabled={updateInvoice.isPending}
          className="cursor-pointer rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {updateInvoice.isPending ? t("submitting") : t("confirm")}
        </button>
      </div>
    </form>
  );
}

export function DraftEditModal({
  invoice,
  isOpen,
  onClose,
}: {
  invoice: InvoiceListItem;
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.edit");
  const titleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const { data, isLoading, error } = useInvoicePreview(
    isOpen ? invoice.id : null,
  );

  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = "hidden";
    modalRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const trapFocus = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const focusables =
      modalRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!focusables?.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={trapFocus}
      className="fixed inset-0 z-300 flex items-end justify-center bg-gray-950/50 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        ref={modalRef}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl dark:border-gray-600 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          <h2
            id={titleId}
            className="truncate text-sm font-bold uppercase tracking-tight"
          >
            {t("title", { number: invoice.invoiceNumber })}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="shrink-0 cursor-pointer text-slate-400 transition-colors hover:text-black dark:text-gray-400 dark:hover:text-gray-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-gray-100 px-6 py-4 dark:bg-gray-950">
          <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">
            {t("hint")}
          </p>

          {isLoading && <p className="text-sm">{t("loading")}</p>}
          {error && <p className="text-sm text-red-600">{error.message}</p>}

          {data && <DraftEditForm preview={data} onClose={onClose} />}
        </div>
      </div>
    </div>
  );
}
