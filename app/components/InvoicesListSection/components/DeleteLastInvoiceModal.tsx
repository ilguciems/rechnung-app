"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { Button } from "@/app/components/Button";
import Modal from "@/app/components/Modal";
import { useAuth } from "@/hooks";
import { ROUTES } from "@/lib/api-routes";

/**
 * Confirms deleting the newest unsent draft. The row action only appears when
 * the draft is deletable, but the server is the judge: a stale list gets a 409
 * and the list refreshes, which removes the action with it.
 */
export default function DeleteLastInvoiceModal({
  invoiceId,
  invoiceNumber,
  onClose,
}: {
  invoiceId: string;
  invoiceNumber: string;
  onClose: () => void;
}) {
  const { orgRole } = useAuth();
  const queryClient = useQueryClient();
  const t = useTranslations("invoicesList.deleteLast");

  const invalidate = () =>
    queryClient.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] === "invoices" ||
        query.queryKey[0] === "dashboard" ||
        query.queryKey[0] === "organization-logs" ||
        query.queryKey[0] === "organization-stats",
    });

  const deleteLastInvoice = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `${ROUTES.INVOICES_LAST}?id=${encodeURIComponent(invoiceId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? t("error"));
      }
      return res.json();
    },
    onSuccess: async () => {
      await invalidate();
      toast.success(t("success"));
    },
    onError: async (error) => {
      // The list may be stale (a newer invoice exists): refresh first so the
      // deleted row is correct when the modal closes.
      await invalidate();
      toast.error(error.message);
    },
    onSettled: () => {
      onClose();
    },
  });

  return (
    <Modal
      title={t("modalTitle")}
      closeLabel={t("close")}
      closeDisabled={deleteLastInvoice.isPending}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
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
            {t("confirm")}
          </Button>
        </>
      }
    >
      <p className="text-sm font-semibold">{invoiceNumber}</p>
      <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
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
  );
}
