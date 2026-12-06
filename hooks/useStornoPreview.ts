"use client";

import { useQuery } from "@tanstack/react-query";
import { ROUTES } from "@/lib/api-routes";

export type StornoPreviewItem = {
  itemId: string;
  description: string;
  unitPrice: number;
  taxRate: number | null;
  quantity: number;
};

export type StornoPreviewData = {
  invoiceNumber: string;
  items: StornoPreviewItem[];
};

export function useStornoPreview(invoiceId: string | null) {
  return useQuery<StornoPreviewData, Error>({
    queryKey: ["storno-preview", invoiceId],
    enabled: Boolean(invoiceId),
    queryFn: async () => {
      const res = await fetch(ROUTES.INVOICE_STORNO(invoiceId as string));

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Laden");
      }

      return res.json();
    },
  });
}
