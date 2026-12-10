import { computeInvoiceTotals, getItemGrossTotal } from "../invoice-totals";

const item = (
  quantity: number,
  unitPrice: number,
  taxRate?: number | null,
) => ({
  quantity,
  unitPrice,
  taxRate,
});

describe("computeInvoiceTotals", () => {
  it("splits the VAT-inclusive prices into net per rate", () => {
    const totals = computeInvoiceTotals([item(2, 119, 19), item(1, 107, 7)], {
      isSubjectToVAT: true,
    });

    expect(totals.netTotal).toBeCloseTo(300, 10);
    expect(totals.vatByRate[19]).toBeCloseTo(38, 10);
    expect(totals.vatByRate[7]).toBeCloseTo(7, 10);
    expect(totals.grossTotal).toBeCloseTo(345, 10);
  });

  it("keeps the gross sum for a small business, even with a rate left on an item", () => {
    // Items created before the form stopped sending a rate keep theirs. A §19
    // document prints the stored prices as the amounts owed, so the net total
    // has to be their plain sum — otherwise the rows and the total disagree.
    const items = [item(2, 119, 19), item(1, 50.5, 7)];
    const totals = computeInvoiceTotals(items, { isSubjectToVAT: false });

    expect(totals.vatByRate).toEqual({});
    expect(totals.vatTotal).toBe(0);
    expect(totals.netTotal).toBeCloseTo(288.5, 10);
    expect(totals.grossTotal).toBeCloseTo(288.5, 10);
  });

  it("matches the printed row of a small business invoice", () => {
    const single = item(1, 20, 19);
    const totals = computeInvoiceTotals([single], { isSubjectToVAT: false });

    expect(getItemGrossTotal(single)).toBe(20);
    expect(totals.netTotal).toBe(20);
  });

  it("treats a missing tax rate as zero", () => {
    const totals = computeInvoiceTotals([item(3, 10, null)], {
      isSubjectToVAT: true,
    });

    expect(getItemGrossTotal(item(1, 20))).toBe(20);
    expect(totals.netTotal).toBe(30);
    expect(totals.grossTotal).toBe(30);
  });

  it("sums items with the same rate into one VAT line", () => {
    const totals = computeInvoiceTotals(
      [item(1, 11.9, 19), item(1, 11.9, 19)],
      { isSubjectToVAT: true },
    );

    expect(Object.keys(totals.vatByRate)).toEqual(["19"]);
    expect(totals.vatByRate[19]).toBeCloseTo(3.8, 10);
  });
});
