/**
 * How a document treats VAT (EN 16931 BT-151, §13b UStG).
 *
 * Per invoice, not per company: a construction business bills Bauleistungen
 * under §13b and other services at the standard rate, so the treatment is a
 * property of the transaction and is frozen with the document.
 */
export const TAX_TREATMENTS = ["STANDARD", "REVERSE_CHARGE"] as const;

export type TaxTreatment = (typeof TAX_TREATMENTS)[number];

export const DEFAULT_TAX_TREATMENT: TaxTreatment = "STANDARD";

export const isTaxTreatment = (value: unknown): value is TaxTreatment =>
  TAX_TREATMENTS.includes(value as TaxTreatment);

/**
 * Whether a document adds VAT to its stored prices. A company that does not
 * charge VAT never divides — its price is already the amount owed — and a
 * reverse charge document shows no VAT either: the recipient owes it.
 */
export const documentChargesVat = (
  isSubjectToVAT: boolean,
  taxTreatment?: TaxTreatment | null,
): boolean => isSubjectToVAT && taxTreatment !== "REVERSE_CHARGE";
