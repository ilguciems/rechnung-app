/**
 * The unit of a position, as the UN/ECE Recommendation 20 codes EN 16931 asks
 * for (BT-130).
 *
 * The list is deliberately short: a small business bills pieces, hours, days and
 * the occasional lump sum. Every value here is a code a validator knows, so the
 * XML never carries an invented unit — and the printed form is the German
 * abbreviation a customer reads.
 */
export const DEFAULT_UNIT_CODE = "C62";

export const UNITS = [
  { code: "C62", short: "Stk." },
  { code: "HUR", short: "Std." },
  { code: "DAY", short: "Tag" },
  { code: "LS", short: "Psch." },
] as const;

export type UnitCode = (typeof UNITS)[number]["code"];

export const UNIT_CODES = UNITS.map((unit) => unit.code);

export const isUnitCode = (value: unknown): value is UnitCode =>
  UNIT_CODES.includes(value as UnitCode);

/**
 * The abbreviation printed next to the quantity. Rows created before the column
 * existed carry no unit, and those keep printing a bare number rather than
 * pretending every historical position was a piece.
 */
export const unitShortLabel = (code?: string | null): string | undefined => {
  if (!code) return undefined;

  const unit = UNITS.find((entry) => entry.code === code);

  return unit?.short ?? code;
};
