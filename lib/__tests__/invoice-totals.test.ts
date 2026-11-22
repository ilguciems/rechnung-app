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

  it("charges no VAT for small businesses and keeps the gross sum", () => {
    const totals = computeInvoiceTotals([item(2, 119, 19), item(1, 50.5, 7)], {
      isSubjectToVAT: false,
    });

    expect(totals.vatByRate).toEqual({});
    expect(totals.vatTotal).toBe(0);
    expect(totals.grossTotal).toBeCloseTo(totals.netTotal, 10);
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
