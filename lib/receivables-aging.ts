import { PAYMENT_TERM_DAYS } from "@/lib/document-terms";

/** Aging buckets of open receivables, in the order the statistics page shows them. */
export const AGING_BUCKETS = [
  "notDue",
  "d1_30",
  "d31_60",
  "d61_90",
  "over90",
] as const;

export type AgingBucket = (typeof AGING_BUCKETS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days past the payment term, counted from the invoice date. */
export const daysOverdue = (invoiceDate: Date, now: Date = new Date()) =>
  Math.floor((now.getTime() - invoiceDate.getTime()) / DAY_MS) -
  PAYMENT_TERM_DAYS;

/** An invoice is not due yet until the payment term has fully run out. */
export const agingBucket = (days: number): AgingBucket => {
  if (days < 1) return "notDue";
  if (days <= 30) return "d1_30";
  if (days <= 60) return "d31_60";
  if (days <= 90) return "d61_90";
  return "over90";
};
