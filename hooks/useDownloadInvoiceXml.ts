"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";

/**
 * Downloads the e-invoice XML of a document.
 *
 * The server answers 409 with a German sentence when the frozen data cannot
 * become an e-invoice (no tax number, no seller contact, no customer email), and
 * that sentence is the whole point: the user has to learn what is missing, not
 * that "something failed".
 */
export function useDownloadInvoiceXml() {
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();

  const downloadXml = async (id: string, invoiceNumber?: string) => {
    try {
      setLoading(true);
      const res = await fetch(ROUTES.INVOICE_EINVOICE(id));

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;

        toast.error(
          body?.error ?? "Die E-Rechnung konnte nicht erzeugt werden",
        );
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `${invoiceNumber ?? id}.xml`;
      link.click();

      URL.revokeObjectURL(url);
      queryClient.invalidateQueries({ queryKey: ["organization-logs"] });
    } catch (err) {
      console.error(err);
      toast.error("Die E-Rechnung konnte nicht erzeugt werden");
    } finally {
      setLoading(false);
    }
  };

  return { downloadXml, loading };
}
