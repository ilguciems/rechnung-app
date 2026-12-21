import {
  endOfMonth,
  endOfYear,
  format,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns";

/**
 * Quick date ranges for the invoice list. The presets are resolved in the
 * browser on every read and sent to the API as plain `from`/`to` days, so the
 * URL never carries a stale precomputed range; "custom" keeps the days the
 * user picked.
 */
export const INVOICE_PERIOD_FILTERS = [
  "this-month",
  "last-month",
  "last-30-days",
  "this-year",
  "custom",
] as const;
export type InvoicePeriodFilter = (typeof INVOICE_PERIOD_FILTERS)[number];
export type InvoicePeriodPreset = Exclude<InvoicePeriodFilter, "custom">;

const isoDay = (value: Date) => format(value, "yyyy-MM-dd");

export function periodRange(
  period: InvoicePeriodPreset,
  now: Date = new Date(),
): { from: string; to: string } {
  switch (period) {
    case "this-month":
      return { from: isoDay(startOfMonth(now)), to: isoDay(endOfMonth(now)) };
    case "last-month": {
      const month = subMonths(now, 1);

      return {
        from: isoDay(startOfMonth(month)),
        to: isoDay(endOfMonth(month)),
      };
    }
    case "last-30-days":
      return { from: isoDay(subDays(now, 29)), to: isoDay(now) };
    case "this-year":
      return { from: isoDay(startOfYear(now)), to: isoDay(endOfYear(now)) };
  }
}
