"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import {
  type CompanyFieldChange,
  formatCompanyFieldValue,
} from "@/lib/company-display";

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

type Props = {
  changes: CompanyFieldChange[];
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function CompanyChangesModal({
  changes,
  isPending,
  onCancel,
  onConfirm,
}: Props) {
  const t = useTranslations("company");
  const translate = t as unknown as (key: string) => string;
  const titleId = useId();
  const descriptionId = useId();
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    modalRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    return () => {
      document.body.style.overflow = "";
      previousFocus?.focus();
    };
  }, []);

  const trapFocus = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      if (!isPending) onCancel();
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
      aria-describedby={descriptionId}
      onKeyDown={trapFocus}
      className="fixed inset-0 z-300 flex items-end justify-center bg-gray-950/50 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        ref={modalRef}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl dark:border-gray-600 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          <h2
            id={titleId}
            className="truncate text-sm font-bold uppercase tracking-tight"
          >
            {t("changeModal.title")}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            aria-label={t("changeModal.close")}
            className="shrink-0 cursor-pointer text-slate-500 transition-colors hover:text-black disabled:cursor-not-allowed dark:text-gray-400 dark:hover:text-gray-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <p
            id={descriptionId}
            className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {t("changeModal.warning")}
          </p>

          <dl className="space-y-3">
            {changes.map((change) => (
              <div key={change.field}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                  {t(`view.labels.${change.field}`)}
                </dt>
                <dd className="mt-1 text-sm text-gray-900 dark:text-gray-100">
                  <span className="block text-gray-600 dark:text-gray-300">
                    {t("changeModal.from")}:{" "}
                    {formatCompanyFieldValue(
                      change.field,
                      change.from,
                      translate,
                      {
                        maskIban: true,
                      },
                    )}
                  </span>
                  <span className="block font-medium">
                    {t("changeModal.to")}:{" "}
                    {formatCompanyFieldValue(
                      change.field,
                      change.to,
                      translate,
                      {
                        maskIban: true,
                      },
                    )}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="cursor-pointer px-4 py-2 text-xs font-bold text-slate-600 transition-colors hover:text-black disabled:cursor-not-allowed dark:text-gray-300 dark:hover:text-gray-100"
          >
            {t("changeModal.cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="cursor-pointer rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? t("saving") : t("changeModal.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
