import { PAYMENT_TERM_DAYS } from "@/lib/document-terms";

type PaymentNoteInvoice = {
  status: "OPEN" | "PAID" | "ISSUED" | "CANCELLED";
  paidAtIssue?: boolean;
  paymentMethod?: string | null;
};

/**
 * Customer-facing payment wording of a document, fixed at issuance. The live
 * payment status is bookkeeping only: an invoice paid later keeps its payment
 * term, and a cancelled original keeps the wording it was issued with.
 * Correction documents are never collected and get no wording.
 */
export function getInvoicePaymentNote(invoice: PaymentNoteInvoice): string {
  if (invoice.status === "ISSUED") {
    return "";
  }

  if (invoice.paidAtIssue) {
    return invoice.paymentMethod
      ? `Betrag bereits dankend erhalten (${invoice.paymentMethod}).`
      : "Betrag bereits dankend erhalten.";
  }

  return `Zahlungsziel: ${PAYMENT_TERM_DAYS} Tage ab Rechnungsdatum`;
}
