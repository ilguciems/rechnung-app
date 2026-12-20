/**
 * Soft shape check for a buyer's VAT identifier (BT-48): a two-letter prefix
 * and a body of digits or capitals. No check digit is verified — the number
 * belongs to another member state and the national formats differ.
 */
const VAT_ID = /^[A-Z]{2}[0-9A-Z]{2,12}$/;

export const normalizeVatId = (value?: string | null): string =>
  value?.trim().toUpperCase() ?? "";

/**
 * What is wrong with the VAT identifier, or undefined when there is nothing to
 * report. `required` is true on a reverse charge document, where BT-48 is
 * mandatory (BR-AE-10). The form renders this while the user types; the schema
 * uses it to refuse an invalid document.
 */
export const vatIdErrorMessage = (
  value: string | null | undefined,
  { required }: { required: boolean },
): string | undefined => {
  const normalized = normalizeVatId(value);

  if (!normalized) {
    return required
      ? "Für Reverse Charge wird die USt-IdNr. des Kunden benötigt"
      : undefined;
  }

  return VAT_ID.test(normalized)
    ? undefined
    : "Ungültige USt-IdNr. (erwartet z. B. DE123456789)";
};
