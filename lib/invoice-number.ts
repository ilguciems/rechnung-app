/** The single format of an invoice number: `INV-<year>-<counter>`. */
export const formatInvoiceNumber = (year: number, counter: number): string =>
  `INV-${year}-${String(counter).padStart(4, "0")}`;

/**
 * Trailing `-<counter>` of a number issued with `counter`. The counter is
 * global per company and never resets with the year, so the suffix identifies
 * the invoice a counter value belongs to.
 */
export const invoiceNumberCounterSuffix = (counter: number): string =>
  `-${String(counter).padStart(4, "0")}`;
