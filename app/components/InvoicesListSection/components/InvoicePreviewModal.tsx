"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { useInvoicePreview } from "@/hooks";
import { InvoicePreviewSheet } from "./InvoicePreviewSheet";

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function InvoicePreviewModal({
  invoiceId,
  onClose,
}: {
  invoiceId: string;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.preview");
  const { data, isLoading, isError } = useInvoicePreview(invoiceId);
  const titleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    modalRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
      return;
    }
    if (e.key !== "Tab") return;

    const focusables =
      modalRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!focusables?.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-300 flex items-end justify-center bg-gray-950/60 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        ref={modalRef}
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl dark:bg-gray-900"
      >
        <header className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-sm font-bold">
              {t("title")}
            </h2>
            {data && (
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                {data.invoiceNumber} · {data.customerName}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={t("close")}
            onClick={onClose}
            className="shrink-0 rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="overflow-y-auto bg-gray-100 p-3 sm:p-6 dark:bg-gray-950">
          {isLoading && <PreviewSkeleton label={t("loading")} />}
          {isError && (
            <p className="mx-auto max-w-2xl rounded-lg bg-white p-4 text-sm text-red-600 shadow-sm">
              {t("error")}
            </p>
          )}
          {data && <InvoicePreviewSheet data={data} />}
        </div>
      </div>
    </div>
  );
}

function PreviewSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-2xl rounded-lg bg-white p-4 shadow-sm sm:p-8"
    >
      <span className="sr-only">{label}</span>
      <div className="space-y-3" aria-hidden="true">
        <div className="h-4 w-1/3 rounded bg-gray-200" />
        <div className="h-3 w-2/3 rounded bg-gray-200" />
        <div className="h-3 w-1/2 rounded bg-gray-200" />
        <div className="h-24 rounded bg-gray-100" />
      </div>
    </div>
  );
}
