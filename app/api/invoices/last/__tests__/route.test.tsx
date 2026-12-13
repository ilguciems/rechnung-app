import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findMembership: vi.fn(),
  findInvoice: vi.fn(),
  transaction: vi.fn(),
  logActivity: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({
  // Keeps the interpolation visible in the assertion: `key:{json}`.
  getTranslations: async () => (key: string, values?: object) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    organizationMember: { findFirst: mocks.findMembership },
    invoice: { findFirst: mocks.findInvoice },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/activity-log", () => ({ logActivity: mocks.logActivity }));
vi.mock("ably", () => ({
  default: {
    Rest: class {
      channels = { get: () => ({ publish: vi.fn() }) };
    },
  },
}));

const { DELETE } = await import("../route");

const lastInvoice = (overrides: Record<string, unknown> = {}) => ({
  id: "inv-1",
  invoiceNumber: "INV-2026-0017",
  createdAt: new Date("2026-12-10T22:42:03Z"),
  invoiceSentAt: null,
  createdByUserId: "user-1",
  items: [],
  stornos: [],
  archives: [],
  ...overrides,
});

const tx = {
  item: { deleteMany: vi.fn() },
  invoice: { delete: vi.fn() },
  company: { update: vi.fn() },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ user: { id: "user-1", name: "Ada" } });
  mocks.findMembership.mockResolvedValue({
    role: "admin",
    organization: { id: "org-1", company: { id: "company-1" } },
  });
  mocks.findInvoice.mockResolvedValue(lastInvoice());
  mocks.transaction.mockImplementation(
    async (fn: (client: typeof tx) => unknown) => fn(tx),
  );
  mocks.logActivity.mockResolvedValue(undefined);
});

describe("DELETE /api/invoices/last", () => {
  it("deletes the draft and takes the invoice number back", async () => {
    const response = await DELETE();

    expect(response.status).toBe(200);
    expect(tx.invoice.delete).toHaveBeenCalledWith({ where: { id: "inv-1" } });
    expect(tx.company.update).toHaveBeenCalledWith({
      where: { id: "company-1" },
      data: { lastInvoiceNumber: { decrement: 1 } },
    });
  });

  it("answers 403 and names the storno instead of a database error", async () => {
    mocks.findInvoice.mockResolvedValue(
      lastInvoice({ stornos: [{ invoiceNumber: "STO-2026-0003" }] }),
    );

    const response = await DELETE();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'lastInvoiceStornoed:{"stornos":"STO-2026-0003"}',
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("answers 403 for a document that is already archived", async () => {
    mocks.findInvoice.mockResolvedValue(
      lastInvoice({ archives: [{ documentType: "INVOICE" }] }),
    );

    const response = await DELETE();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("lastInvoiceArchived");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("answers 403 for a document that was already sent", async () => {
    mocks.findInvoice.mockResolvedValue(
      lastInvoice({ invoiceSentAt: new Date("2026-12-10T23:00:00Z") }),
    );

    const response = await DELETE();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("lastInvoiceSent");
  });

  it("answers 404 when the company has no invoice at all", async () => {
    mocks.findInvoice.mockResolvedValue(null);

    const response = await DELETE();

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("noInvoices");
  });
});
