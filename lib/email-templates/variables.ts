import { addDays } from "date-fns";
import {
  PAYMENT_TERM_DAYS,
  REMINDER_DEADLINE_DAYS,
} from "@/lib/document-terms";
import { formatDate } from "@/lib/format-date";
import type { EmailTemplateKind, EmailTemplateVariables } from "./types";

export type EmailInvoiceLike = {
  customerName: string;
  invoiceNumber: string;
  createdAt: string | number | Date;
  total: number;
  documentType: "INVOICE" | "STORNO";
  stornoOf?: { invoiceNumber: string } | null;
};

export type EmailTemplateContext = "invoice" | "reminder";

export function getEmailTemplateKind(
  invoice: Pick<EmailInvoiceLike, "documentType">,
  type: EmailTemplateContext,
  level?: number,
): EmailTemplateKind {
  if (type === "invoice") {
    return invoice.documentType === "STORNO" ? "STORNO" : "INVOICE";
  }
  if (level === 3) return "REMINDER_3";
  if (level === 2) return "REMINDER_2";
  return "REMINDER_1";
}

const currencyFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});

export function formatEmailAmount(amount: number): string {
  return currencyFormatter.format(amount);
}

/**
 * Values the tokens resolve to. The due date follows the same terms the
 * documents use: an invoice prints "invoice date + PAYMENT_TERM_DAYS", while
 * a dunning letter gives REMINDER_DEADLINE_DAYS from its issue date.
 */
export function buildEmailTemplateVariables(
  invoice: EmailInvoiceLike,
  kind: EmailTemplateKind,
  orgName: string,
  now: Date = new Date(),
): EmailTemplateVariables {
  const issueDate = new Date(invoice.createdAt);
  const dueDate =
    kind === "INVOICE"
      ? formatDate(addDays(issueDate, PAYMENT_TERM_DAYS))
      : kind === "STORNO"
        ? ""
        : formatDate(addDays(now, REMINDER_DEADLINE_DAYS));

  return {
    customerName: invoice.customerName,
    orgName,
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: formatDate(issueDate),
    amount: formatEmailAmount(invoice.total),
    dueDate,
    originalInvoiceNumber: invoice.stornoOf?.invoiceNumber ?? "",
    today: formatDate(now),
  };
}
