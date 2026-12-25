import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  invoiceFindMany: vi.fn(),
  invoiceCount: vi.fn(),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    invoice: {
      findMany: mocks.invoiceFindMany,
      count: mocks.invoiceCount,
    },
  },
}));

const { GET } = await import("../route");

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

const invoiceRow = (overrides: Record<string, unknown> = {}) => ({
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  customerNumber: "KND-0001",
  customerName: "Muster GmbH",
  createdAt: daysAgo(20),
  status: "OPEN",
  invoiceSentAt: daysAgo(10),
  lastReminderLevel: 0,
  firstReminderSentAt: null,
  secondReminderSentAt: null,
  thirdReminderSentAt: null,
  items: [{ quantity: 1, unitPrice: 119 }],
  stornos: [],
  ...overrides,
});

const openInvoices = () => [
  invoiceRow(),
  invoiceRow({
    id: "inv-2",
    invoiceNumber: "INV-2026-0002",
    createdAt: daysAgo(50),
    invoiceSentAt: daysAgo(40),
    items: [{ quantity: 2, unitPrice: 100 }],
    // A partial storno reverses half of the receivable.
    stornos: [{ items: [{ quantity: -1, unitPrice: 50 }] }],
  }),
];

const recentInvoices = () => [
  invoiceRow({
    id: "inv-3",
    invoiceNumber: "INV-2026-0003",
    status: "PAID",
    stornoOf: null,
  }),
  invoiceRow({
    id: "sto-1",
    invoiceNumber: "STO-2026-0001",
    documentType: "STORNO",
    status: "ISSUED",
    refundedAt: null,
    items: [{ quantity: -1, unitPrice: 100 }],
    stornoOf: { isPaid: true },
  }),
  invoiceRow({
    id: "sto-2",
    invoiceNumber: "STO-2026-0002",
    documentType: "STORNO",
    status: "ISSUED",
    refundedAt: daysAgo(1),
    items: [{ quantity: -1, unitPrice: 50 }],
    stornoOf: { isPaid: true },
  }),
  invoiceRow({
    id: "inv-4",
    invoiceNumber: "INV-2026-0004",
    createdAt: daysAgo(60),
    invoiceSentAt: daysAgo(40),
    stornoOf: null,
  }),
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.invoiceFindMany
    .mockResolvedValueOnce(openInvoices())
    .mockResolvedValueOnce([{ items: [{ quantity: -1, unitPrice: 40 }] }])
    .mockResolvedValueOnce(recentInvoices());
  mocks.invoiceCount.mockResolvedValue(3);
});

describe("GET /api/dashboard", () => {
  it("rejects a request without a company", async () => {
    mocks.getAuthData.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.invoiceFindMany).not.toHaveBeenCalled();
    expect(mocks.invoiceCount).not.toHaveBeenCalled();
  });

  it("summarises dispatched receivables and keeps drafts apart", async () => {
    const response = await GET();
    const body = await response.json();

    expect({
      openAmount: body.summary.openAmount,
      openCount: body.summary.openCount,
      overdueAmount: body.summary.overdueAmount,
      overdueCount: body.summary.overdueCount,
      draftCount: body.summary.draftCount,
      refundPendingAmount: body.summary.refundPendingAmount,
      refundPendingCount: body.summary.refundPendingCount,
    }).toEqual({
      openAmount: 269,
      openCount: 2,
      overdueAmount: 150,
      overdueCount: 1,
      draftCount: 3,
      refundPendingAmount: 40,
      refundPendingCount: 1,
    });

    expect(body.overdue).toHaveLength(1);
    expect(body.overdue[0]).toMatchObject({
      invoiceNumber: "INV-2026-0002",
      customerNumber: "KND-0001",
      customerName: "Muster GmbH",
      total: 150,
    });

    // An unsent draft is not a receivable: it is counted, not summed.
    const [openQuery] = mocks.invoiceFindMany.mock.calls[0];
    expect(openQuery.where).toEqual({
      companyId: "company-1",
      documentType: "INVOICE",
      status: "OPEN",
      dispatchedAt: { not: null },
    });
    const [draftQuery] = mocks.invoiceCount.mock.calls[0];
    expect(draftQuery.where).toEqual({
      companyId: "company-1",
      documentType: "INVOICE",
      status: "OPEN",
      dispatchedAt: null,
    });
  });

  it("marks the state of the recent rows", async () => {
    const response = await GET();
    const body = await response.json();

    expect(
      body.recent.map(
        (row: {
          invoiceNumber: string;
          total: number;
          overdue: boolean;
          refundPending: boolean;
        }) => ({
          number: row.invoiceNumber,
          total: row.total,
          overdue: row.overdue,
          refundPending: row.refundPending,
        }),
      ),
    ).toEqual([
      {
        number: "INV-2026-0003",
        total: 119,
        overdue: false,
        refundPending: false,
      },
      {
        number: "STO-2026-0001",
        total: -100,
        overdue: false,
        refundPending: true,
      },
      {
        number: "STO-2026-0002",
        total: -50,
        overdue: false,
        refundPending: false,
      },
      {
        number: "INV-2026-0004",
        total: 119,
        overdue: true,
        refundPending: false,
      },
    ]);
    expect(typeof body.recent[0].createdAt).toBe("string");
  });
});
