import { roundAmount } from "@/lib/money";
import { documentChargesVat, type TaxTreatment } from "@/lib/tax-treatment";

type TotalsItem = {
  quantity: number;
  unitPrice: number;
  taxRate?: number | null;
};

/** What decides whether a document adds VAT: the company and the treatment. */
export type InvoiceTotalsOptions = {
  isSubjectToVAT: boolean;
  /** §13b UStG: a reverse charge document shows no VAT, whatever the company does. */
  taxTreatment?: TaxTreatment | null;
};

export type InvoiceTotals = {
  /** Sum of the line amounts without the VAT they include. */
  netTotal: number;
  /** Net line amounts per rate, keyed by the rate itself. */
  netByRate: Record<number, number>;
  /** VAT amount per rate, keyed by the rate itself. */
  vatByRate: Record<number, number>;
  vatTotal: number;
  /** What the customer owes: the net total plus the VAT for taxable companies. */
  grossTotal: number;
};

export const getItemTaxRate = (item: TotalsItem): number => item.taxRate ?? 0;

export const getItemGrossTotal = (item: TotalsItem): number =>
  item.quantity * item.unitPrice;

/**
 * Prices are stored VAT included, so the net amount is derived from them. A
 * company that does not charge VAT never divides: its stored price is already
 * the amount the customer owes, and a rate that an old item still carries must
 * not shrink it. The same holds for a reverse charge document — whoever owes
 * the VAT, the invoice states the price as it was agreed.
 */
export const getItemNetTotal = (
  item: TotalsItem,
  { isSubjectToVAT, taxTreatment }: InvoiceTotalsOptions,
): number =>
  documentChargesVat(isSubjectToVAT, taxTreatment)
    ? item.quantity * (item.unitPrice / (1 + getItemTaxRate(item) / 100))
    : getItemGrossTotal(item);

/**
 * Single source of truth for the invoice totals: the PDF renderer, the HTML
 * preview and the e-invoice mapper all go through here, so a change can never
 * make them drift apart.
 *
 * Cents are the unit of an invoice, so every line is rounded once and the sums
 * are built from those rounded amounts. Summing unrounded values and rounding
 * the result would let a cent appear out of nowhere — and EN 16931 compares
 * `TaxExclusiveAmount` against the sum of the line amounts, so an e-invoice
 * built on unrounded lines fails its own arithmetic.
 */
export function computeInvoiceTotals(
  items: readonly TotalsItem[],
  { isSubjectToVAT, taxTreatment }: InvoiceTotalsOptions,
): InvoiceTotals {
  const chargesVat = documentChargesVat(isSubjectToVAT, taxTreatment);
  let netTotal = 0;
  const netByRateMap = new Map<number, number>();

  for (const item of items) {
    const rate = getItemTaxRate(item);
    const itemNet = roundAmount(
      getItemNetTotal(item, { isSubjectToVAT, taxTreatment }),
    );

    netTotal += itemNet;
    netByRateMap.set(rate, (netByRateMap.get(rate) ?? 0) + itemNet);
  }

  const netByRate: Record<number, number> = {};
  const vatByRate: Record<number, number> = {};

  for (const [rate, basis] of netByRateMap) {
    netByRate[rate] = roundAmount(basis);

    if (!chargesVat || rate <= 0) continue;

    vatByRate[rate] = roundAmount((basis * rate) / 100);
  }

  const vatTotal = roundAmount(
    Object.values(vatByRate).reduce((sum, value) => sum + value, 0),
  );

  return {
    netTotal: roundAmount(netTotal),
    netByRate,
    vatByRate,
    vatTotal,
    grossTotal: roundAmount(chargesVat ? netTotal + vatTotal : netTotal),
  };
}
