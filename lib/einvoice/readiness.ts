/**
 * Whether a company can issue e-invoices at all, and what it still lacks.
 *
 * This is the seller half of what `toXRechnung` refuses: BT-31/BT-32 (a tax
 * identifier) and, because the German CIUS asks for the whole BG-6 group,
 * BT-41/42/43 (contact point, phone, email). The buyer half — BT-49, the
 * electronic address, which we take from the customer's email — depends on the
 * document, not on the company, and can only be checked per invoice.
 *
 * One list, used by the settings form and by `PATCH /api/company`, so the switch
 * cannot be turned on by a request the form would have refused.
 */
export type EInvoiceRequirement =
  | "taxIdentifier"
  | "contactPoint"
  | "phone"
  | "email";

export type EInvoiceReadiness = {
  ready: boolean;
  missing: EInvoiceRequirement[];
};

type SellerData = {
  ustId?: string | null;
  steuernummer?: string | null;
  contactPoint?: string | null;
  phone?: string | null;
  email?: string | null;
};

const isBlank = (value?: string | null) => !value?.trim();

export function eInvoiceReadiness(company: SellerData): EInvoiceReadiness {
  const missing: EInvoiceRequirement[] = [];

  if (isBlank(company.ustId) && isBlank(company.steuernummer)) {
    missing.push("taxIdentifier");
  }

  if (isBlank(company.contactPoint)) missing.push("contactPoint");
  if (isBlank(company.phone)) missing.push("phone");
  if (isBlank(company.email)) missing.push("email");

  return { ready: missing.length === 0, missing };
}
