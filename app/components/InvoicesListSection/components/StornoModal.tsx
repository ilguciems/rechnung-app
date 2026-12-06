"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useCreateStorno, useStornoPreview } from "@/hooks";

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function StornoModal({
  invoiceId,
  invoiceNumber,
  isOpen,
  onClose,
}: {
  invoiceId: string;
  invoiceNumber: string;
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.storno");
  const titleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const { data, isLoading, error } = useStornoPreview(
    isOpen ? invoiceId : null,
  );
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const createStorno = useCreateStorno(invoiceId, onClose);

  useEffect(() => {
    if (!data) return;

    setQuantities(
      Object.fromEntries(
        data.items.map((item) => [item.itemId, item.quantity]),
      ),
    );
  }, [data]);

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

  const selected = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (selected.length === 0) return;

    createStorno.mutate({
      items: selected,
      reason: reason.trim() || undefined,
    });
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
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl dark:border-gray-600 dark:bg-gray-800"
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

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">
            {t("warning")}
          </p>

          {isLoading && <p className="text-sm">{t("loading")}</p>}
          {error && <p className="text-sm text-red-600">{error.message}</p>}

          {data && (
            <form id="storno-form" onSubmit={submit} className="space-y-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500">
                    <th className="pb-1 font-medium">{t("position")}</th>
                    <th className="pb-1 font-medium">{t("remaining")}</th>
                    <th className="pb-1 font-medium">{t("quantity")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.itemId}>
                      <td className="py-1 pr-2">{item.description}</td>
                      <td className="py-1 pr-2">{item.quantity}</td>
                      <td className="py-1">
                        <input
                          type="number"
                          min={0}
                          max={item.quantity}
                          step={1}
                          aria-label={`${t("quantity")}: ${item.description}`}
                          value={quantities[item.itemId] ?? item.quantity}
                          onChange={(event) => {
                            const next = Math.max(
                              0,
                              Math.min(
                                item.quantity,
                                Number(event.target.value),
                              ),
                            );
                            setQuantities((prev) => ({
                              ...prev,
                              [item.itemId]: next,
                            }));
                          }}
                          className="w-20 rounded border p-1 dark:border-gray-700 dark:bg-gray-800"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <label className="block text-sm">
                <span className="mb-1 block font-medium">{t("reason")}</span>
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  rows={2}
                  className="w-full rounded border p-2 dark:border-gray-700 dark:bg-gray-800"
                />
              </label>
            </form>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          <button
            type="button"
            onClick={onClose}
            disabled={createStorno.isPending}
            className="cursor-pointer px-4 py-2 text-xs font-bold text-slate-500 transition-colors hover:text-black disabled:cursor-not-allowed dark:text-gray-400 dark:hover:text-gray-100"
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            form="storno-form"
            disabled={createStorno.isPending || !data || selected.length === 0}
            className="cursor-pointer rounded bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {createStorno.isPending ? t("submitting") : t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
