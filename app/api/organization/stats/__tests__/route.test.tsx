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
  customerId: "cust-1",
  customerName: "Muster GmbH",
  customerIsBusiness: true,
  taxTreatment: "STANDARD",
  deliveryMethod: "EMAIL",
  dispatchChannel: null,
  companySnapshot: { isSubjectToVAT: true },
  createdAt: new Date(),
  dispatchedAt: daysAgo(40),
  invoiceSentAt: daysAgo(40),
  lastReminderLevel: 0,
  firstReminderSentAt: null,
  secondReminderSentAt: null,
  thirdReminderSentAt: null,
  stornoOf: null,
  stornos: [],
  items: [{ quantity: 1, unitPrice: 100 }],
  ...overrides,
});

type QueryRows = {
  range?: unknown[];
  open?: unknown[];
  paid?: unknown[];
  refunded?: unknown[];
  prior?: unknown[];
};

// The route reads the period, the open receivables, the payments, the refunds
// and the invoices from before the range; their where clause tells them apart.
const mockInvoices = ({
  range = [],
  open = [],
  paid = [],
  refunded = [],
  prior = [],
}: QueryRows) =>
  mocks.invoiceFindMany.mockImplementation(
    (args: { where?: Record<string, unknown> }) => {
      const where = args?.where ?? {};
      if (where.createdAt) {
        const createdAt = where.createdAt as { gte?: unknown };
        return Promise.resolve(createdAt.gte ? range : prior);
      }
      if (where.paidAt) return Promise.resolve(paid);
      if (where.refundedAt) return Promise.resolve(refunded);
      return Promise.resolve(open);
    },
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    org: { id: "org-1", companyId: "company-1", role: "admin" },
  });
});

describe("GET /api/organization/stats", () => {
  it("rejects members who are not organization admins", async () => {
    mocks.getAuthData.mockResolvedValue({
      org: { id: "org-1", companyId: "company-1", role: "member" },
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );

    expect(response.status).toBe(403);
    expect(mocks.invoiceFindMany).not.toHaveBeenCalled();
  });

  it("counts overdue and expected amounts with the list's reminder rule", async () => {
    // Sent 40 days ago with no reminder: overdue at level 1.
    const overdue = invoice();
    // Sent 20 days ago: the first reminder is due within 14 days.
    const dueSoon = invoice({
      invoiceSentAt: daysAgo(20),
      items: [{ quantity: 1, unitPrice: 50 }],
    });
    // Sent 10 days ago: nothing due in the next two weeks yet.
    const notDueYet = invoice({
      invoiceSentAt: daysAgo(10),
      items: [{ quantity: 1, unitPrice: 30 }],
    });
    // Reminded 5 days ago: still overdue while the 14-day wait runs.
    const reminded = invoice({
      lastReminderLevel: 1,
      firstReminderSentAt: daysAgo(5),
      items: [{ quantity: 1, unitPrice: 70 }],
    });

    mockInvoices({
      range: [
        overdue,
        dueSoon,
        notDueYet,
        reminded,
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
      ],
      open: [overdue, dueSoon, notDueYet, reminded],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { stats, chartData } = await response.json();

    expect(stats).toMatchObject({
      totalRevenue: 200,
      pendingAmount: 250,
      overdueAmount: 170,
      expectedNext14Days: 50,
      cancelledAmount: 0,
      cancelledCount: 0,
      invoiceCount: 5,
      averageInvoice: 90,
      averagePaymentDays: null,
    });
    expect(
      chartData.reduce(
        (sum: number, bucket: { pending: number }) => sum + bucket.pending,
        0,
      ),
    ).toBe(250);
  });

  it("nets partial stornos against dispatched receivables only", async () => {
    mockInvoices({
      range: [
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
      ],
      open: [
        invoice({
          items: [{ quantity: 1, unitPrice: 100 }],
          stornos: [{ items: [{ quantity: -1, unitPrice: 40 }] }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { stats, chartData } = await response.json();

    expect(stats).toMatchObject({
      totalRevenue: 0,
      pendingAmount: 60,
      overdueAmount: 60,
      cancelledAmount: 65,
      cancelledCount: 2,
      invoiceCount: 1,
      averageInvoice: 100,
    });
    expect(
      chartData.reduce(
        (sum: number, bucket: { pending: number }) => sum + bucket.pending,
        0,
      ),
    ).toBe(60);
  });

  it("keeps receivables as of today when the selected range is empty", async () => {
    mockInvoices({
      open: [
        // Issued almost a year ago, sent 40 days ago: overdue today.
        invoice({
          createdAt: daysAgo(330),
          dispatchedAt: daysAgo(40),
          invoiceSentAt: daysAgo(40),
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        // Issued last year, sent 20 days ago: the reminder is due in 10 days.
        invoice({
          createdAt: daysAgo(300),
          dispatchedAt: daysAgo(20),
          invoiceSentAt: daysAgo(20),
          items: [{ quantity: 1, unitPrice: 50 }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=3m"),
    );
    const { stats } = await response.json();

    expect(stats).toMatchObject({
      totalRevenue: 0,
      cancelledAmount: 0,
      pendingAmount: 150,
      overdueAmount: 100,
      expectedNext14Days: 50,
    });
  });

  it("groups payments and refunds by the month they happened", async () => {
    const now = new Date();

    mockInvoices({
      range: [
        invoice({
          status: "PAID",
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        invoice({ items: [{ quantity: 1, unitPrice: 60 }] }),
        invoice({
          documentType: "STORNO",
          status: "ISSUED",
          dispatchedAt: null,
          invoiceSentAt: null,
          stornoOf: { status: "PAID", dispatchedAt: daysAgo(5) },
          items: [{ quantity: -1, unitPrice: 20 }],
        }),
      ],
      paid: [
        invoice({
          status: "PAID",
          paidAt: now,
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        // Paid this month although it was issued earlier: that is the point
        // of grouping by the payment date instead of the invoice date.
        invoice({
          status: "PAID",
          createdAt: daysAgo(120),
          paidAt: now,
          items: [{ quantity: 2, unitPrice: 25 }],
        }),
      ],
      refunded: [
        invoice({
          documentType: "STORNO",
          status: "ISSUED",
          createdAt: daysAgo(90),
          refundedAt: now,
          items: [{ quantity: -1, unitPrice: 20 }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=3m"),
    );
    const { cashFlow } = await response.json();

    expect(cashFlow.at(-1)).toMatchObject({
      billed: 140,
      received: 150,
      refunded: 20,
    });
  });

  it("buckets open receivables by their days past the payment term", async () => {
    const openSince = (daysOld: number, unitPrice: number) =>
      invoice({
        createdAt: daysAgo(daysOld),
        dispatchedAt: daysAgo(daysOld),
        invoiceSentAt: daysAgo(daysOld),
        items: [{ quantity: 1, unitPrice }],
      });

    mockInvoices({
      open: [
        openSince(10, 100),
        openSince(35, 50),
        openSince(70, 70),
        openSince(100, 20),
        openSince(200, 10),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { aging } = await response.json();

    expect(aging).toEqual([
      { bucket: "notDue", amount: 100 },
      { bucket: "d1_30", amount: 50 },
      { bucket: "d31_60", amount: 70 },
      { bucket: "d61_90", amount: 20 },
      { bucket: "over90", amount: 10 },
    ]);
  });

  it("counts issued invoices and averages payment days without prepaid invoices", async () => {
    const now = new Date();

    mockInvoices({
      range: [
        invoice({ status: "PAID", items: [{ quantity: 1, unitPrice: 300 }] }),
        invoice({ items: [{ quantity: 1, unitPrice: 100 }] }),
        // Drafts, stornos and cancelled originals are not issued invoices.
        invoice({
          dispatchedAt: null,
          invoiceSentAt: null,
          items: [{ quantity: 1, unitPrice: 999 }],
        }),
        invoice({
          documentType: "STORNO",
          status: "ISSUED",
          dispatchedAt: null,
          invoiceSentAt: null,
          stornoOf: { status: "PAID", dispatchedAt: daysAgo(10) },
          items: [{ quantity: -1, unitPrice: 50 }],
        }),
        invoice({
          status: "CANCELLED",
          items: [{ quantity: 1, unitPrice: 400 }],
        }),
      ],
      paid: [
        invoice({
          status: "PAID",
          createdAt: daysAgo(40),
          paidAt: now,
          items: [{ quantity: 1, unitPrice: 300 }],
        }),
        invoice({
          status: "PAID",
          createdAt: daysAgo(20),
          paidAt: now,
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        // Paid at issue: counts as money received, not as payment behaviour.
        invoice({
          status: "PAID",
          paidAtIssue: true,
          createdAt: daysAgo(5),
          paidAt: now,
          items: [{ quantity: 1, unitPrice: 80 }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { stats } = await response.json();

    expect(stats).toMatchObject({
      invoiceCount: 2,
      averageInvoice: 200,
      averagePaymentDays: 30,
    });
  });

  it("ranks the top customers by net billed revenue", async () => {
    mockInvoices({
      range: [
        invoice({
          customerId: "a",
          customerName: "Alpha GmbH",
          status: "PAID",
          items: [{ quantity: 1, unitPrice: 300 }],
        }),
        invoice({
          customerId: "a",
          customerName: "Alpha GmbH",
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        // A correction reduces the customer's revenue for the range.
        invoice({
          customerId: "a",
          customerName: "Alpha GmbH",
          documentType: "STORNO",
          status: "ISSUED",
          dispatchedAt: null,
          invoiceSentAt: null,
          stornoOf: { status: "PAID", dispatchedAt: daysAgo(10) },
          items: [{ quantity: -1, unitPrice: 50 }],
        }),
        invoice({
          customerId: "b",
          customerName: "Beta AG",
          items: [{ quantity: 1, unitPrice: 200 }],
        }),
        // Old invoice without a customer link still groups by the frozen name.
        invoice({
          customerId: null,
          customerName: "Gamma KG",
          items: [{ quantity: 1, unitPrice: 150 }],
        }),
        // A correction-only customer nets negative and is not a top customer.
        invoice({
          customerId: "c",
          customerName: "Delta e.K.",
          documentType: "STORNO",
          status: "ISSUED",
          dispatchedAt: null,
          invoiceSentAt: null,
          stornoOf: { status: "PAID", dispatchedAt: daysAgo(5) },
          items: [{ quantity: -1, unitPrice: 80 }],
        }),
        invoice({
          customerId: "d",
          customerName: "Draft GmbH",
          dispatchedAt: null,
          invoiceSentAt: null,
          items: [{ quantity: 1, unitPrice: 999 }],
        }),
        invoice({
          customerId: "e",
          customerName: "Epsilon OHG",
          items: [{ quantity: 1, unitPrice: 10 }],
        }),
        invoice({
          customerId: "f",
          customerName: "Zeta GmbH",
          items: [{ quantity: 1, unitPrice: 10 }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { topCustomers } = await response.json();

    // Six customers have a positive net amount; the list keeps the best five.
    expect(topCustomers).toEqual([
      {
        customerId: "a",
        name: "Alpha GmbH",
        amount: 350,
        count: 2,
        share: 0.486,
      },
      { customerId: "b", name: "Beta AG", amount: 200, count: 1, share: 0.278 },
      {
        customerId: null,
        name: "Gamma KG",
        amount: 150,
        count: 1,
        share: 0.208,
      },
      {
        customerId: "e",
        name: "Epsilon OHG",
        amount: 10,
        count: 1,
        share: 0.014,
      },
      {
        customerId: "f",
        name: "Zeta GmbH",
        amount: 10,
        count: 1,
        share: 0.014,
      },
    ]);
  });

  it("splits billed revenue by VAT rate and special treatments", async () => {
    mockInvoices({
      range: [
        // 2 × 119 gross at 19 %: net 200, VAT 38.
        invoice({
          status: "PAID",
          items: [{ quantity: 2, unitPrice: 119, taxRate: 19 }],
        }),
        // 2 × 107 gross at 7 %: net 200, VAT 14.
        invoice({ items: [{ quantity: 2, unitPrice: 107, taxRate: 7 }] }),
        // §13b: the recipient owes the tax, the stored price is the net amount.
        invoice({
          taxTreatment: "REVERSE_CHARGE",
          items: [{ quantity: 1, unitPrice: 65, taxRate: 19 }],
        }),
        // §19: a company that does not charge VAT.
        invoice({
          companySnapshot: { isSubjectToVAT: false },
          items: [{ quantity: 1, unitPrice: 50, taxRate: null }],
        }),
        // A storno reverses the VAT of the original it was issued for.
        invoice({
          documentType: "STORNO",
          status: "ISSUED",
          dispatchedAt: null,
          invoiceSentAt: null,
          stornoOf: { status: "PAID", dispatchedAt: daysAgo(10) },
          items: [{ quantity: -1, unitPrice: 119, taxRate: 19 }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { vatBreakdown } = await response.json();

    expect(vatBreakdown).toEqual([
      { kind: "rate", rate: 19, net: 100, vat: 19 },
      { kind: "rate", rate: 7, net: 200, vat: 14 },
      { kind: "reverseCharge", net: 65, vat: 0 },
      { kind: "smallBusiness", net: 50, vat: 0 },
    ]);
  });

  it("breaks payments down by method and invoices by delivery channel", async () => {
    const now = new Date();

    mockInvoices({
      range: [
        invoice({
          status: "PAID",
          dispatchChannel: "EMAIL",
          companySnapshot: { isSubjectToVAT: true, eInvoiceEnabled: true },
        }),
        // Sent by post, but with the switch on and a business customer the
        // document is still an e-invoice.
        invoice({
          dispatchChannel: "POST",
          companySnapshot: { isSubjectToVAT: true, eInvoiceEnabled: true },
        }),
        // A private customer never gets an e-invoice.
        invoice({
          customerIsBusiness: false,
          dispatchChannel: null,
          companySnapshot: { isSubjectToVAT: true, eInvoiceEnabled: true },
        }),
        // Dispatched before the channel was recorded: fall back to the intent.
        invoice({ dispatchChannel: null, deliveryMethod: "POST" }),
        // A draft was never dispatched.
        invoice({
          dispatchedAt: null,
          invoiceSentAt: null,
          items: [{ quantity: 1, unitPrice: 999 }],
        }),
      ],
      paid: [
        invoice({
          status: "PAID",
          paidAt: now,
          paymentMethod: "Überweisung",
          items: [{ quantity: 1, unitPrice: 300 }],
        }),
        invoice({
          status: "PAID",
          paidAt: now,
          paymentMethod: "Überweisung",
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        invoice({
          status: "PAID",
          paidAt: now,
          paymentMethod: "PayPal",
          items: [{ quantity: 1, unitPrice: 50 }],
        }),
        // A later payment without a recorded method.
        invoice({
          status: "PAID",
          paidAt: now,
          paymentMethod: null,
          items: [{ quantity: 1, unitPrice: 30 }],
        }),
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { paymentMethods, delivery } = await response.json();

    expect(paymentMethods).toEqual([
      { method: "Überweisung", amount: 400, count: 2, share: 0.833 },
      { method: "PayPal", amount: 50, count: 1, share: 0.104 },
      { method: null, amount: 30, count: 1, share: 0.063 },
    ]);
    expect(delivery).toEqual({ email: 2, post: 2, eInvoice: 2 });
  });

  it("splits revenue by customer type and counts new against returning customers", async () => {
    mockInvoices({
      range: [
        invoice({
          customerId: "a",
          customerName: "Alpha GmbH",
          status: "PAID",
          items: [{ quantity: 1, unitPrice: 300 }],
        }),
        invoice({
          customerId: "a",
          customerName: "Alpha GmbH",
          items: [{ quantity: 1, unitPrice: 100 }],
        }),
        invoice({
          customerId: "b",
          customerName: "Beta AG",
          items: [{ quantity: 1, unitPrice: 200 }],
        }),
        invoice({
          customerId: "c",
          customerName: "Clara Privat",
          customerIsBusiness: false,
          items: [{ quantity: 1, unitPrice: 150 }],
        }),
        // A correction nets against the business bucket of its customer.
        invoice({
          customerId: "a",
          customerName: "Alpha GmbH",
          documentType: "STORNO",
          status: "ISSUED",
          dispatchedAt: null,
          invoiceSentAt: null,
          stornoOf: { status: "PAID", dispatchedAt: daysAgo(10) },
          items: [{ quantity: -1, unitPrice: 50 }],
        }),
        // A draft is neither billed nor a customer of the period.
        invoice({
          customerId: "d",
          customerName: "Draft GmbH",
          dispatchedAt: null,
          invoiceSentAt: null,
          items: [{ quantity: 1, unitPrice: 999 }],
        }),
      ],
      prior: [{ customerId: "a", customerName: "Alpha GmbH" }],
    });

    const response = await GET(
      new Request("http://localhost/api/organization/stats?range=6m"),
    );
    const { customerTypes, customerBase } = await response.json();

    expect(customerTypes).toEqual([
      { type: "business", amount: 550, count: 3, share: 0.786 },
      { type: "private", amount: 150, count: 1, share: 0.214 },
    ]);
    expect(customerBase).toEqual({ newCustomers: 2, returningCustomers: 1 });
  });
});
