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
    expect(totals.netByRate[19]).toBeCloseTo(200, 10);
    expect(totals.netByRate[7]).toBeCloseTo(100, 10);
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

  it("shows no VAT on a reverse charge document of a taxable company", () => {
    // §13b UStG: the recipient owes the tax, so the stored 65 per hour is the
    // amount owed — not gross and never divided, whatever a rate still says.
    const totals = computeInvoiceTotals([item(8, 65, 19)], {
      isSubjectToVAT: true,
      taxTreatment: "REVERSE_CHARGE",
    });

    expect(totals.vatByRate).toEqual({});
    expect(totals.vatTotal).toBe(0);
    expect(totals.netTotal).toBe(520);
    expect(totals.grossTotal).toBe(520);
  });

  it("matches the printed row of a small business invoice", () => {
    const single = item(1, 20, 19);
    const totals = computeInvoiceTotals([single], { isSubjectToVAT: false });

    expect(getItemGrossTotal(single)).toBe(20);
    expect(totals.netTotal).toBe(20);
  });

  it("rounds every line once instead of rounding the sum", () => {
    // 1.00 gross at 7 % is 0.934579… net. Ten of them are 9.34579… unrounded
    // (9.35) but 9.30 once each line is a rounded cent amount — and only the
    // second version can be compared against the line amounts in an e-invoice.
    const totals = computeInvoiceTotals(
      Array.from({ length: 10 }, () => item(1, 1, 7)),
      { isSubjectToVAT: true },
    );

    expect(totals.netTotal).toBe(9.3);
    expect(totals.vatByRate[7]).toBe(0.65);
    expect(totals.grossTotal).toBe(9.95);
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
