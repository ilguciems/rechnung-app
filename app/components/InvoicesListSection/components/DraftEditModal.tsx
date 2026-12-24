"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/app/components/Button";
import { LoadingState } from "@/app/components/LoadingState";
import Modal from "@/app/components/Modal";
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

type UpdateInvoiceMutation = ReturnType<typeof useUpdateInvoice>;

function DraftEditForm({
  preview,
  updateInvoice,
}: {
  preview: InvoicePreviewData;
  updateInvoice: UpdateInvoiceMutation;
}) {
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
    <form
      id="draft-edit-form"
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4"
    >
      <InvoiceFields
        control={control}
        register={register}
        errors={errors}
        setValue={setValue}
        setFocus={setFocus}
        company={company}
        canSendEmail={requiresEmail}
      />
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
  const { data, isLoading, error } = useInvoicePreview(
    isOpen ? invoice.id : null,
  );
  const updateInvoice = useUpdateInvoice(invoice.id, onClose);

  if (!isOpen) return null;

  return (
    <Modal
      title={t("title", { number: invoice.invoiceNumber })}
      closeLabel={t("close")}
      closeDisabled={updateInvoice.isPending}
      onClose={onClose}
      size="xl"
      bodyClassName="min-h-0 flex-1 overflow-y-auto bg-gray-100 px-6 py-4 dark:bg-gray-950"
      footer={
        data ? (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={updateInvoice.isPending}
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              form="draft-edit-form"
              loading={updateInvoice.isPending}
            >
              {t("confirm")}
            </Button>
          </>
        ) : undefined
      }
    >
      <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
        {t("hint")}
      </p>

      {isLoading && (
        <LoadingState label={t("loading")} size="sm" className="py-8" />
      )}
      {error && (
        <p className="text-sm text-red-700 dark:text-red-400">
          {error.message}
        </p>
      )}

      {data && <DraftEditForm preview={data} updateInvoice={updateInvoice} />}
    </Modal>
  );
}
