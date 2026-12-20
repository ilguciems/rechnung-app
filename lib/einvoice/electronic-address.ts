/**
 * EAS scheme for the buyer's electronic address (BT-49-1 / BT-34-1).
 *
 * The list is deliberately short: an email (EM), the routing id a public-sector
 * buyer assigns (0204, Leitweg-ID) and a GLN (0088) cover what a small business
 * can realistically hold. Every value is a scheme the engine and the validator
 * know, so the XML never carries an invented one.
 */
export const ELECTRONIC_ADDRESS_SCHEMES = ["EM", "0204", "0088"] as const;

export type ElectronicAddressScheme =
  (typeof ELECTRONIC_ADDRESS_SCHEMES)[number];

export const DEFAULT_ELECTRONIC_ADDRESS_SCHEME: ElectronicAddressScheme = "EM";

export const isElectronicAddressScheme = (
  value: unknown,
): value is ElectronicAddressScheme =>
  ELECTRONIC_ADDRESS_SCHEMES.includes(value as ElectronicAddressScheme);

/** Leitstelle (2–12 digits) – Ordnungsnummer (5) – Prüfziffer (2), e.g. 04011000-12345-34. */
const LEITWEG_ID = /^\d{2,12}-\d{5}-\d{2}$/;
/** A GLN is 13 digits; the GS1 check digit is left to the validator. */
const GLN = /^\d{13}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ElectronicAddressProblem = "required" | "invalid";

/**
 * Checks the electronic address against the selected EAS scheme.
 *
 * An empty address is fine under EM: it falls back to the customer's email, as
 * it always did. A routing scheme (Leitweg-ID, GLN) promises a value of its
 * own, so it needs one, and the value has to look like what that scheme
 * carries. Soft on purpose: shapes only, no check digits.
 */
export const electronicAddressProblem = (
  address: string | null | undefined,
  scheme: ElectronicAddressScheme | null | undefined,
): ElectronicAddressProblem | undefined => {
  const value = address?.trim() ?? "";
  const selected = scheme ?? DEFAULT_ELECTRONIC_ADDRESS_SCHEME;

  if (!value) {
    return selected === DEFAULT_ELECTRONIC_ADDRESS_SCHEME
      ? undefined
      : "required";
  }

  switch (selected) {
    case "EM":
      return EMAIL.test(value) ? undefined : "invalid";
    case "0204":
      return LEITWEG_ID.test(value) ? undefined : "invalid";
    case "0088":
      return GLN.test(value) ? undefined : "invalid";
  }
};
