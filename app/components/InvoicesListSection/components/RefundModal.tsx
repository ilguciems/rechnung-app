"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useSetInvoiceRefunded } from "@/hooks";

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Local calendar date as YYYY-MM-DD, the value a date input expects. */
const todayIso = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);

  return local.toISOString().slice(0, 10);
};

/**
 * Bookkeeping only (Phase 11): records or edits the day the money of a storno
 * went back to the customer. Nothing here touches the archived document.
 */
export function RefundModal({
  invoiceId,
  invoiceNumber,
  refundedAt,
  isOpen,
  onClose,
}: {
  invoiceId: string;
  invoiceNumber: string;
  refundedAt: string | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.refund");
  const titleId = useId();
  const dateId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const setRefunded = useSetInvoiceRefunded();
  const [date, setDate] = useState(
    () => refundedAt?.slice(0, 10) ?? todayIso(),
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

  const save = (value: string | null) => {
    setRefunded.mutate(
      { id: invoiceId, refundedAt: value },
      { onSuccess: onClose },
    );
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    save(date || null);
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
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-gray-600 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          <h2
            id={titleId}
            className="truncate text-sm font-bold uppercase tracking-tight"
          >
            {t("title", { number: invoiceNumber })}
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

        <form id="refund-form" onSubmit={submit} className="px-6 py-4">
          <label htmlFor={dateId} className="block text-sm">
            <span className="mb-1 block font-medium">{t("dateLabel")}</span>
            <input
              id={dateId}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-full rounded border p-2 dark:border-gray-700 dark:bg-gray-800"
            />
          </label>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {t("hint")}
          </p>
        </form>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          {refundedAt ? (
            <button
              type="button"
              onClick={() => save(null)}
              disabled={setRefunded.isPending}
              className="cursor-pointer text-xs font-bold text-red-600 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:text-red-300"
            >
              {t("remove")}
            </button>
          ) : (
            <span />
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={setRefunded.isPending}
              className="cursor-pointer px-4 py-2 text-xs font-bold text-slate-500 transition-colors hover:text-black disabled:cursor-not-allowed dark:text-gray-400 dark:hover:text-gray-100"
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              form="refund-form"
              disabled={setRefunded.isPending}
              className="cursor-pointer rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {setRefunded.isPending ? t("submitting") : t("confirm")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
