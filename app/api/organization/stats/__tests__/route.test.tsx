import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  invoiceFindMany: vi.fn(),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("@/lib/prisma-client", () => ({
  prisma: { invoice: { findMany: mocks.invoiceFindMany } },
}));

const { GET } = await import("../route");

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

const invoice = (overrides: Record<string, unknown> = {}) => ({
  documentType: "INVOICE",
  status: "OPEN",
  createdAt: new Date(),
  dispatchedAt: daysAgo(40),
  invoiceSentAt: daysAgo(40),
  lastReminderLevel: 0,
  firstReminderSentAt: null,
  secondReminderSentAt: null,
  thirdReminderSentAt: null,
  stornoOf: null,
  items: [{ quantity: 1, unitPrice: 100 }],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    org: { id: "org-1", companyId: "company-1" },
  });
});

describe("GET /api/organization/stats", () => {
  it("counts overdue and expected amounts with the list's reminder rule", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      // Sent 40 days ago with no reminder: overdue at level 1.
      invoice(),
      // Sent 20 days ago: the first reminder is due within 14 days.
      invoice({
        invoiceSentAt: daysAgo(20),
        items: [{ quantity: 1, unitPrice: 50 }],
      }),
      // Sent 10 days ago: nothing due in the next two weeks yet.
      invoice({
        invoiceSentAt: daysAgo(10),
        items: [{ quantity: 1, unitPrice: 30 }],
      }),
      // Reminded 5 days ago: still overdue while the 14-day wait runs.
      invoice({
        lastReminderLevel: 1,
        firstReminderSentAt: daysAgo(5),
        items: [{ quantity: 1, unitPrice: 70 }],
      }),
      invoice({
        status: "PAID",
        items: [{ quantity: 1, unitPrice: 200 }],
      }),
      // An unsent draft is not a receivable yet: it stays out of the open
      // total and the chart, just as on the dashboard.
      invoice({
        dispatchedAt: null,
        invoiceSentAt: null,
        items: [{ quantity: 1, unitPrice: 999 }],
      }),
    ]);

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { stats, chartData } = await response.json();

    expect(stats).toMatchObject({
      totalRevenue: 200,
      pendingAmount: 250,
      overdueAmount: 170,
      expectedNext14Days: 50,
    });
    expect(
      chartData.reduce(
        (sum: number, bucket: { pending: number }) => sum + bucket.pending,
        0,
      ),
    ).toBe(250);
  });

  it("nets partial stornos against dispatched receivables only", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      invoice({ items: [{ quantity: 1, unitPrice: 100 }] }),
      invoice({
        documentType: "STORNO",
        status: "ISSUED",
        dispatchedAt: null,
        invoiceSentAt: null,
        stornoOf: { status: "OPEN", dispatchedAt: daysAgo(10) },
        items: [{ quantity: -1, unitPrice: 40 }],
      }),
      // A correction of an undispatched draft does not touch receivables.
      invoice({
        documentType: "STORNO",
        status: "ISSUED",
        dispatchedAt: null,
        invoiceSentAt: null,
        stornoOf: { status: "OPEN", dispatchedAt: null },
        items: [{ quantity: -1, unitPrice: 25 }],
      }),
    ]);

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { stats, chartData } = await response.json();

    expect(stats).toMatchObject({
      totalRevenue: 0,
      pendingAmount: 60,
      cancelledAmount: 65,
    });
    expect(
      chartData.reduce(
        (sum: number, bucket: { pending: number }) => sum + bucket.pending,
        0,
      ),
    ).toBe(60);
  });
});
