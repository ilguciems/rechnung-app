import { PAYMENT_TERM_DAYS } from "@/lib/document-terms";

type PaymentNoteInvoice = {
  status: "OPEN" | "PAID" | "ISSUED" | "CANCELLED";
  paidAtIssue?: boolean;
  paymentMethod?: string | null;
};

/**
 * Customer-facing payment wording of a document. A document issued as already paid
 * carries the received-note from the start; documents without a payment state
 * (corrections) get no wording here.
 */
export function getInvoicePaymentNote(invoice: PaymentNoteInvoice): string {
  if (invoice.status === "PAID") {
    if (invoice.paidAtIssue) {
      return invoice.paymentMethod
        ? `Betrag bereits dankend erhalten (${invoice.paymentMethod}).`
        : "Betrag bereits dankend erhalten.";
    }

    return "Rechnung ist bereits vollständig bezahlt.";
  }

  if (invoice.status === "OPEN") {
    return `Zahlungsziel: ${PAYMENT_TERM_DAYS} Tage ab Rechnungsdatum`;
  }

  return "";
}
