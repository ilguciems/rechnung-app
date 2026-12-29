/**
 * Wording and terms that end up inside a document.
 *
 * They live here rather than in the renderer because the same text has to
 * appear twice: on the page the customer receives and in the XML an e-invoice
 * carries. Two copies drift, and a document that says one thing and declares
 * another is worse than either.
 */

/** Payment term in days; the invoice prints it and the e-invoice derives the due date from it. */
export const PAYMENT_TERM_DAYS = 30;

/** Days a dunning letter gives the customer to pay after it is issued. */
export const REMINDER_DEADLINE_DAYS = 7;

/** Required wording for a company that does not charge VAT (§19 UStG). */
export const SMALL_BUSINESS_NOTE =
  "Hinweis: Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.";

/**
 * Required wording for a reverse charge invoice (§13b UStG). It also serves as
 * the exemption reason of the `AE` breakdown in the XML (BT-120), so page and
 * e-invoice cannot disagree about what the recipient owes.
 */
export const REVERSE_CHARGE_NOTE =
  "Hinweis: Steuerschuldnerschaft des Leistungsempfängers gemäß § 13b UStG.";
