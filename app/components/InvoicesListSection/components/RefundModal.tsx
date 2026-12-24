"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/app/components/Button";
import Modal from "@/app/components/Modal";
import { useSetInvoiceRefunded } from "@/hooks";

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
  const dateId = useId();
  const setRefunded = useSetInvoiceRefunded();
  const [date, setDate] = useState(
    () => refundedAt?.slice(0, 10) ?? todayIso(),
  );

  if (!isOpen) return null;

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
    <Modal
      title={t("title", { number: invoiceNumber })}
      closeLabel={t("close")}
      closeDisabled={setRefunded.isPending}
      onClose={onClose}
      size="md"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          {refundedAt ? (
            <Button
              type="button"
              variant="danger-ghost"
              size="sm"
              onClick={() => save(null)}
              disabled={setRefunded.isPending}
            >
              {t("remove")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={setRefunded.isPending}
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              form="refund-form"
              loading={setRefunded.isPending}
            >
              {setRefunded.isPending ? t("submitting") : t("confirm")}
            </Button>
          </div>
        </div>
      }
    >
      <form id="refund-form" onSubmit={submit} className="space-y-2">
        <label htmlFor={dateId} className="block text-sm">
          <span className="mb-1 block font-medium">{t("dateLabel")}</span>
          <input
            id={dateId}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="w-full rounded-lg border border-gray-300 p-2 dark:border-gray-700 dark:bg-gray-800"
          />
        </label>
        <p className="text-xs text-gray-600 dark:text-gray-300">{t("hint")}</p>
      </form>
    </Modal>
  );
}
