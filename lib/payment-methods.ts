/**
 * Payment methods offered for a paid-at-issuance invoice.
 *
 * The value is stored verbatim on the invoice and printed into the PDF note
 * ("Betrag bereits dankend erhalten (Vorkasse)."), so it must stay the German
 * term; only the UI label is translated.
 */
export const PAYMENT_METHOD_LABEL_KEYS = {
  Vorkasse: "advancePayment",
  Überweisung: "bankTransfer",
  Barzahlung: "cash",
  "EC-Karte": "debitCard",
  Kreditkarte: "creditCard",
  PayPal: "paypal",
  "SEPA-Lastschrift": "sepaDirectDebit",
  Sonstiges: "other",
} as const;

export type PaymentMethod = keyof typeof PAYMENT_METHOD_LABEL_KEYS;

export const PAYMENT_METHODS = Object.keys(
  PAYMENT_METHOD_LABEL_KEYS,
) as PaymentMethod[];
