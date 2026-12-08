/**
 * Date formatting shared by client components that are rendered on the server
 * too. Passing the locale and the time zone explicitly keeps the server output
 * and the browser output identical, so hydration does not mismatch; without
 * them each side uses its own defaults (the container runs in UTC with an
 * en-US locale, the browser in Europe/Berlin with de-DE).
 */
const LOCALE = "de-DE";
const TIME_ZONE = "Europe/Berlin";

// German invoices are dated with leading zeros (01.10.2026, not 1.10.2026).
const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: TIME_ZONE,
};

const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  ...DATE_OPTIONS,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
};

type DateInput = string | number | Date;

export function formatDate(value: DateInput): string {
  return new Date(value).toLocaleDateString(LOCALE, DATE_OPTIONS);
}

export function formatDateTime(value: DateInput): string {
  return new Date(value).toLocaleString(LOCALE, DATE_TIME_OPTIONS);
}
