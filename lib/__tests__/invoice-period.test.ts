import { periodRange } from "../invoice-period";

describe("periodRange", () => {
  const now = new Date(2026, 0, 15, 12, 0, 0);

  it("covers the whole current month", () => {
    expect(periodRange("this-month", now)).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
    });
  });

  it("steps into the previous year for last month in January", () => {
    expect(periodRange("last-month", now)).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
  });

  it("looks 30 days back including today", () => {
    expect(periodRange("last-30-days", now)).toEqual({
      from: "2025-12-17",
      to: "2026-01-15",
    });
  });

  it("covers the whole current year", () => {
    expect(periodRange("this-year", now)).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });
  });
});
