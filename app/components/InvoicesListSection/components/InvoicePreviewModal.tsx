"use client";

import { useTranslations } from "next-intl";
import Modal from "@/app/components/Modal";
import { Skeleton } from "@/app/components/Skeleton";
import { useInvoicePreview } from "@/hooks";
import { InvoicePreviewSheet } from "./InvoicePreviewSheet";

export function InvoicePreviewModal({
  invoiceId,
  onClose,
}: {
  invoiceId: string;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.preview");
  const { data, isLoading, isError } = useInvoicePreview(invoiceId);

  return (
    <Modal
      title={t("title")}
      subtitle={
        data ? `${data.invoiceNumber} · ${data.customerName}` : undefined
      }
      closeLabel={t("close")}
      onClose={onClose}
      size="2xl"
      bodyClassName="min-h-0 flex-1 overflow-y-auto bg-gray-100 p-3 sm:p-6 dark:bg-gray-950"
    >
      {isLoading && <PreviewSkeleton label={t("loading")} />}
      {isError && (
        <p className="mx-auto max-w-2xl rounded-lg bg-white p-4 text-sm text-red-700 shadow-sm dark:text-red-400">
          {t("error")}
        </p>
      )}
      {data && <InvoicePreviewSheet data={data} />}
    </Modal>
  );
}

function PreviewSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-2xl rounded-lg bg-white p-4 shadow-sm sm:p-8 dark:bg-gray-800"
    >
      <span className="sr-only">{label}</span>
      <div className="space-y-3" aria-hidden="true">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}
