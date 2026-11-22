/**
 * Legal forms whose name has to appear next to the company name on invoices
 * (`Muster GmbH`). The remaining ones only describe the business and stay out
 * of the name.
 */
export const NAMED_REQUIRED_FORMS = [
  "GBR",
  "GMBH",
  "UG",
  "AG",
  "OHG",
  "KG",
  "GMBH_CO_KG",
  "KGaA",
  "SE",
  "EWIV",
] as const;

export const LEGAL_FORM_VALUES = {
  KLEINGEWERBE: "Kleingewerbe",
  FREIBERUFLER: "Freiberufler",
  GBR: "GbR",
  EINZELKAUFMANN: "Einzelkaufmann",
  OHG: "OhG",
  KG: "KG",
  GMBH_CO_KG: "Gmbh & Co. KG",
  GMBH: "GmbH",
  UG: "UG",
  AG: "AG",
  KGaA: "KGaA",
  SE: "SE",
  EWIV: "EWIV",
} as const;

export type LegalFormKey = keyof typeof LEGAL_FORM_VALUES;

export function isNamedLegalForm(value: string): value is LegalFormKey {
  return (NAMED_REQUIRED_FORMS as readonly string[]).includes(value);
}

export function getDisplayCompanyName(company: {
  name: string;
  legalForm: string;
}): string {
  return isNamedLegalForm(company.legalForm)
    ? `${company.name} ${LEGAL_FORM_VALUES[company.legalForm]}`
    : company.name;
}
