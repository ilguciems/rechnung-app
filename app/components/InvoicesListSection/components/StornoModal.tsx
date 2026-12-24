"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/app/components/Button";
import { LoadingState } from "@/app/components/LoadingState";
import Modal from "@/app/components/Modal";
import { useCreateStorno, useStornoPreview } from "@/hooks";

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

  if (!isOpen) return null;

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
    <Modal
      title={t("title", { number: invoiceNumber })}
      closeLabel={t("close")}
      closeDisabled={createStorno.isPending}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={createStorno.isPending}
          >
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form="storno-form"
            variant="danger"
            loading={createStorno.isPending}
            disabled={!data || selected.length === 0}
          >
            {t("confirm")}
          </Button>
        </>
      }
    >
      <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
        {t("warning")}
      </p>

      {isLoading && (
        <LoadingState label={t("loading")} size="sm" className="py-8" />
      )}
      {error && (
        <p className="text-sm text-red-700 dark:text-red-400">
          {error.message}
        </p>
      )}

      {data && (
        <form id="storno-form" onSubmit={submit} className="space-y-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-600 dark:text-gray-300">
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
                          Math.min(item.quantity, Number(event.target.value)),
                        );
                        setQuantities((prev) => ({
                          ...prev,
                          [item.itemId]: next,
                        }));
                      }}
                      className="w-20 rounded-lg border border-gray-300 p-1 dark:border-gray-700 dark:bg-gray-800"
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
              className="w-full rounded-lg border border-gray-300 p-2 dark:border-gray-700 dark:bg-gray-800"
            />
          </label>
        </form>
      )}
    </Modal>
  );
}
