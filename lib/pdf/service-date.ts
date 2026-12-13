/**
 * The date the page prints as "Leistungsdatum" (BT-72).
 *
 * A document states the date the work was done in every case, because the XML
 * states it in every case: `toEInvoice` sends `serviceDate ?? issue date`, and a
 * page that stays silent would know less than its own machine-readable copy.
 *
 * A storno falls back to the date of the invoice it reverses, never to its own:
 * the performance it takes back happened then, and printing the day of the
 * cancellation as the delivery date would be a false statement rather than a
 * redundant one.
 */
export type ServiceDateInput = {
  serviceDate?: Date | string | null;
  createdAt: Date | string;
  stornoOf?: { invoiceNumber: string; createdAt: Date | string } | null;
};

export const effectiveServiceDate = (
  invoice: ServiceDateInput,
): Date | string =>
  invoice.serviceDate ?? invoice.stornoOf?.createdAt ?? invoice.createdAt;
