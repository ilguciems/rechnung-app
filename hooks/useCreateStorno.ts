"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";

export type StornoInput = {
  items: { itemId: string; quantity: number }[];
  reason?: string;
};

export function useCreateStorno(invoiceId: string, onSuccess?: () => void) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: StornoInput) => {
      const res = await fetch(ROUTES.INVOICE_STORNO(invoiceId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Stornieren");
      }

      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "invoices" ||
          query.queryKey[0] === "organization-logs" ||
          query.queryKey[0] === "organization-stats" ||
          query.queryKey[0] === "storno-preview",
      });
      toast.success("Stornorechnung erstellt!");
      onSuccess?.();
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
