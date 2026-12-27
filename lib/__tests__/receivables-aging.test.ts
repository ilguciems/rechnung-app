import { agingBucket, daysOverdue } from "../receivables-aging";

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-26T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);

describe("daysOverdue", () => {
  it("counts whole days past the 30-day payment term from the invoice date", () => {
    expect(daysOverdue(daysAgo(29), now)).toBe(-1);
    expect(daysOverdue(daysAgo(30), now)).toBe(0);
    expect(daysOverdue(daysAgo(31), now)).toBe(1);
  });
});

describe("agingBucket", () => {
  it("puts invoices that are not due yet into notDue", () => {
    expect(agingBucket(-10)).toBe("notDue");
    expect(agingBucket(0)).toBe("notDue");
  });

  it("maps days past due to the 30-day buckets", () => {
    expect(agingBucket(1)).toBe("d1_30");
    expect(agingBucket(30)).toBe("d1_30");
    expect(agingBucket(31)).toBe("d31_60");
    expect(agingBucket(60)).toBe("d31_60");
    expect(agingBucket(61)).toBe("d61_90");
    expect(agingBucket(90)).toBe("d61_90");
    expect(agingBucket(91)).toBe("over90");
  });
});
