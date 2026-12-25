"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";
import type { Invoice } from "@/lib/zod-schema";

/**
 * Saves an invoice that has not been sent yet (docs/rechnungskorrektur.md §5).
 * Once the document left the house, the server answers 409 and the correction
 * document takes over.
 */
export function useUpdateInvoice(invoiceId: string, onSuccess?: () => void) {
  const queryClient = useQueryClient();

  return useMutation<Invoice, Error, Invoice>({
    mutationFn: async (values: Invoice) => {
      const res = await fetch(ROUTES.INVOICE(invoiceId), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Speichern");
      }

      return res.json();
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "invoices" ||
          query.queryKey[0] === "dashboard" ||
          query.queryKey[0] === "invoice-preview" ||
          query.queryKey[0] === "organization-logs" ||
          query.queryKey[0] === "organization-stats",
      });
      toast.success("Rechnung aktualisiert!");
      onSuccess?.();
    },

    onError: (error) => {
      toast.error(error.message);
    },
  });
}
