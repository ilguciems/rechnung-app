"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";

/**
 * Marks an invoice as dispatched by post. Used when email works but the user
 * deliberately prints: a plain download is only a preview in that state.
 */
export function useDispatchInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(ROUTES.INVOICE_DISPATCH(id), { method: "POST" });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Versenden");
      }

      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "invoices" ||
          query.queryKey[0] === "organization-logs" ||
          query.queryKey[0] === "organization-stats",
      });
      toast.success("Als versendet markiert!");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
