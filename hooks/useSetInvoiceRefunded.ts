"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";

/** Records (or clears) the refund date of a storno — bookkeeping only. */
export function useSetInvoiceRefunded() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      refundedAt,
    }: {
      id: string;
      refundedAt: string | null;
    }) => {
      const res = await fetch(ROUTES.INVOICE(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundedAt }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Aktualisieren");
      }
      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "invoices" ||
          query.queryKey[0] === "dashboard" ||
          query.queryKey[0] === "organization-logs",
      });
      toast.success("Rückzahlung gespeichert!");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
