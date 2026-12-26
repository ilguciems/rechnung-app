"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";

const filenameFrom = (header: string | null, fallback: string) =>
  header?.match(/filename="?([^";]+)"?/)?.[1] ?? fallback;

/**
 * Marks an invoice as dispatched by post. The response is the document itself,
 * so the marking and the file the user prints cannot drift apart.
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

      const filename = filenameFrom(
        res.headers.get("Content-Disposition"),
        `invoice-${id}.pdf`,
      );
      const url = URL.createObjectURL(await res.blob());

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);

      return { sha256: res.headers.get("X-Document-Sha256") };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "invoices" ||
          query.queryKey[0] === "dashboard" ||
          query.queryKey[0] === "organization-logs" ||
          query.queryKey[0] === "organization-stats",
      });
      toast.success("Als versendet markiert, PDF heruntergeladen!");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
