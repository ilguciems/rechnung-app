import { describe, expect, it } from "vitest";
import {
  getOverduePaymentLevel,
  getReminderState,
  overdueInvoiceWhere,
} from "../invoice-overdue";

const NOW = new Date("2026-12-24T12:00:00.000Z");

const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

const invoice = (overrides: Record<string, unknown> = {}) => ({
  status: "OPEN" as const,
  invoiceSentAt: daysAgo(10),
  lastReminderLevel: 0,
  firstReminderSentAt: null,
  secondReminderSentAt: null,
  thirdReminderSentAt: null,
  ...overrides,
});

describe("getOverduePaymentLevel", () => {
  it("is not overdue before the payment term runs out", () => {
    expect(
      getOverduePaymentLevel(invoice({ invoiceSentAt: daysAgo(29) }), NOW),
    ).toBeNull();
  });

  it("becomes overdue with the first reminder after 30 days", () => {
    expect(
      getOverduePaymentLevel(invoice({ invoiceSentAt: daysAgo(30) }), NOW),
    ).toBe(1);
  });

  it("waits 14 days after a reminder before the next level is due", () => {
    const reminded = invoice({
      invoiceSentAt: daysAgo(50),
      lastReminderLevel: 1,
      firstReminderSentAt: daysAgo(13),
    });

    // Already reminded: still overdue, with the level reached while waiting.
    expect(getOverduePaymentLevel(reminded, NOW)).toBe(1);
    expect(
      getOverduePaymentLevel(
        invoice({
          ...reminded,
          firstReminderSentAt: daysAgo(14),
        }),
        NOW,
      ),
    ).toBe(2);
  });

  it("stays overdue on the last level without a next step", () => {
    expect(
      getOverduePaymentLevel(
        invoice({
          lastReminderLevel: 3,
          thirdReminderSentAt: daysAgo(1),
        }),
        NOW,
      ),
    ).toBe(3);
  });

  it("only applies to open invoices that have left the house", () => {
    expect(
      getOverduePaymentLevel(
        invoice({ status: "PAID", invoiceSentAt: daysAgo(60) }),
        NOW,
      ),
    ).toBeNull();
    expect(
      getOverduePaymentLevel(invoice({ invoiceSentAt: null }), NOW),
    ).toBeNull();
  });
});

describe("getReminderState", () => {
  it("counts from the last reminder over the dispatch date", () => {
    expect(
      getReminderState(
        invoice({
          invoiceSentAt: daysAgo(50),
          lastReminderLevel: 1,
          firstReminderSentAt: daysAgo(5),
        }),
        NOW,
      ),
    ).toEqual({
      currentLevel: 1,
      daysToWait: 14,
      daysSinceLastAction: 5,
      nextLevelDue: false,
    });
  });

  it("has no state before the invoice was sent", () => {
    expect(getReminderState(invoice({ invoiceSentAt: null }), NOW)).toBeNull();
  });
});

describe("overdueInvoiceWhere", () => {
  it("expresses the same rule as a query", () => {
    const where = overdueInvoiceWhere(NOW);

    expect(where.status).toBe("OPEN");
    const [reminded, expired] = where.OR as Record<string, unknown>[];

    expect(reminded.lastReminderLevel).toEqual({ gte: 1 });
    expect(reminded.OR).toHaveLength(4);

    expect(expired.OR).toEqual([
      { lastReminderLevel: null },
      { lastReminderLevel: 0 },
    ]);
    expect(expired.invoiceSentAt).toEqual({
      lte: new Date("2026-11-24T12:00:00.000Z"),
    });
  });
});
