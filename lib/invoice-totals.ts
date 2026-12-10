type TotalsItem = {
  quantity: number;
  unitPrice: number;
  taxRate?: number | null;
};

export type InvoiceTotals = {
  /** Sum of the line amounts without the VAT they include. */
  netTotal: number;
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
 * not shrink it.
 */
export const getItemNetTotal = (
  item: TotalsItem,
  { isSubjectToVAT }: { isSubjectToVAT: boolean },
): number =>
  isSubjectToVAT
    ? item.quantity * (item.unitPrice / (1 + getItemTaxRate(item) / 100))
    : getItemGrossTotal(item);

/**
 * Single source of truth for the invoice totals: the PDF renderer and the HTML
 * preview both go through here, so a change can never make them drift apart.
 */
export function computeInvoiceTotals(
  items: readonly TotalsItem[],
  { isSubjectToVAT }: { isSubjectToVAT: boolean },
): InvoiceTotals {
  let netTotal = 0;
  const vatByRate: Record<number, number> = {};

  for (const item of items) {
    const rate = getItemTaxRate(item);
    const itemNet = getItemNetTotal(item, { isSubjectToVAT });

    netTotal += itemNet;

    if (isSubjectToVAT && rate > 0) {
      vatByRate[rate] = (vatByRate[rate] ?? 0) + (itemNet * rate) / 100;
    }
  }

  const vatTotal = Object.values(vatByRate).reduce(
    (sum, value) => sum + value,
    0,
  );

  return {
    netTotal,
    vatByRate,
    vatTotal,
    grossTotal: isSubjectToVAT ? netTotal + vatTotal : netTotal,
  };
}
