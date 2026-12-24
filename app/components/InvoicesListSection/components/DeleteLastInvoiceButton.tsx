"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import toast from "react-hot-toast";
import { Button } from "@/app/components/Button";
import Modal from "@/app/components/Modal";
import { useAuth } from "@/hooks";
import { ROUTES } from "@/lib/api-routes";

export default function DeleteLastInvoiceButton({
  hasInvoices,
}: {
  hasInvoices: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const { orgRole } = useAuth();
  const queryClient = useQueryClient();
  const t = useTranslations("invoicesList.deleteLast");

  const deleteLastInvoice = useMutation({
    mutationFn: async () => {
      const res = await fetch(ROUTES.INVOICES_LAST, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? t("error"));
      }
      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "invoices" ||
          query.queryKey[0] === "organization-logs",
      });
      setOpen(false);
      toast.success(t("success"));
    },
    onError: (error) => {
      setApiError(error.message);
      toast.error(error.message);
      setOpen(false);
    },
  });

  return (
    <>
      <Button
        type="button"
        variant="danger"
        size="sm"
        onClick={() => setOpen(true)}
        disabled={!hasInvoices || deleteLastInvoice.isPending}
      >
        {t("button")}
      </Button>
      {apiError && (
        <p className="mt-2 text-xs text-red-700 dark:text-red-400">
          {apiError}
        </p>
      )}
      {open && (
        <Modal
          title={t("modalTitle")}
          closeLabel={t("close")}
          closeDisabled={deleteLastInvoice.isPending}
          onClose={() => setOpen(false)}
          size="sm"
          footer={
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setOpen(false)}
                disabled={deleteLastInvoice.isPending}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => deleteLastInvoice.mutate()}
                loading={deleteLastInvoice.isPending}
              >
                {deleteLastInvoice.isPending ? t("deleting") : t("confirm")}
              </Button>
            </>
          }
        >
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {t.rich("modalText", {
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </p>
          {orgRole === "member" && (
            <p className="mt-4 text-sm text-red-700 dark:text-red-400">
              {t.rich("modalWarning", {
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
