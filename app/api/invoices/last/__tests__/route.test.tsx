import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findMembership: vi.fn(),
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
  stornos: [],
  archives: [],
  ...overrides,
});

const tx = {
  $queryRaw: vi.fn(),
  item: { deleteMany: vi.fn() },
  invoice: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
  },
  company: {
    findUniqueOrThrow: vi.fn(),
    updateMany: vi.fn(),
  },
};

const del = (query = "") =>
  DELETE(
    new Request(`http://localhost/api/invoices/last${query}`, {
      method: "DELETE",
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ user: { id: "user-1", name: "Ada" } });
  mocks.findMembership.mockResolvedValue({
    role: "admin",
    organization: { id: "org-1", company: { id: "company-1" } },
  });
  mocks.transaction.mockImplementation(
    async (fn: (client: typeof tx) => unknown) => fn(tx),
  );
  mocks.logActivity.mockResolvedValue(undefined);
  tx.$queryRaw.mockResolvedValue([]);
  tx.company.findUniqueOrThrow.mockResolvedValue({ lastInvoiceNumber: 17 });
  tx.company.updateMany.mockResolvedValue({ count: 1 });
  tx.invoice.findFirst.mockResolvedValue({ id: "inv-1" });
  tx.invoice.findUnique.mockResolvedValue(lastInvoice());
  tx.item.deleteMany.mockResolvedValue({ count: 1 });
  tx.invoice.delete.mockResolvedValue({});
});

describe("DELETE /api/invoices/last", () => {
  it("deletes the draft and takes the invoice number back under the row locks", async () => {
    const response = await del("?id=inv-1");

    expect(response.status).toBe(200);
    // The company row is locked before the counter is read, the invoice row
    // before the guards and the delete.
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.company.updateMany).toHaveBeenCalledWith({
      where: { id: "company-1", lastInvoiceNumber: 17 },
      data: { lastInvoiceNumber: { decrement: 1 } },
    });
    expect(tx.item.deleteMany).toHaveBeenCalledWith({
      where: { invoiceId: "inv-1" },
    });
    expect(tx.invoice.delete).toHaveBeenCalledWith({
      where: { id: "inv-1" },
    });
    expect(await response.json()).toEqual({
      success: true,
      deletedId: "inv-1",
    });
  });

  it("finds the last invoice by the counter suffix, not by createdAt", async () => {
    await del();

    expect(tx.invoice.findFirst).toHaveBeenCalledWith({
      where: {
        companyId: "company-1",
        documentType: "INVOICE",
        invoiceNumber: { endsWith: "-0017" },
      },
      select: { id: true },
    });
  });

  it("lets an admin delete another user's draft", async () => {
    tx.invoice.findUnique.mockResolvedValue(
      lastInvoice({ createdByUserId: "user-2" }),
    );

    const response = await del("?id=inv-1");

    expect(response.status).toBe(200);
    expect(tx.invoice.delete).toHaveBeenCalledWith({
      where: { id: "inv-1" },
    });
  });

  it("answers 409 and deletes nothing when the client clicked a stale row", async () => {
    const response = await del("?id=inv-older");

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("lastInvoiceNotLatest");
    expect(tx.company.updateMany).not.toHaveBeenCalled();
    expect(tx.invoice.delete).not.toHaveBeenCalled();
  });

  it("answers 409 and rolls back when the counter moved under the lock", async () => {
    tx.company.updateMany.mockResolvedValue({ count: 0 });

    const response = await del();

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("lastInvoiceNotLatest");
    expect(tx.invoice.delete).not.toHaveBeenCalled();
  });

  it("answers 403 and names the storno instead of a database error", async () => {
    tx.invoice.findUnique.mockResolvedValue(
      lastInvoice({ stornos: [{ invoiceNumber: "STO-2026-0003" }] }),
    );

    const response = await del();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'lastInvoiceStornoed:{"stornos":"STO-2026-0003"}',
    });
    expect(tx.company.updateMany).not.toHaveBeenCalled();
  });

  it("answers 403 for a document that is already archived", async () => {
    tx.invoice.findUnique.mockResolvedValue(
      lastInvoice({ archives: [{ documentType: "INVOICE" }] }),
    );

    const response = await del();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("lastInvoiceArchived");
    expect(tx.company.updateMany).not.toHaveBeenCalled();
  });

  it("answers 403 for a document that was already sent", async () => {
    tx.invoice.findUnique.mockResolvedValue(
      lastInvoice({ invoiceSentAt: new Date("2026-12-10T23:00:00Z") }),
    );

    const response = await del();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("lastInvoiceSent");
    expect(tx.company.updateMany).not.toHaveBeenCalled();
  });

  it("answers 403 when a member tries to delete another user's draft", async () => {
    mocks.findMembership.mockResolvedValue({
      role: "member",
      organization: { id: "org-1", company: { id: "company-1" } },
    });
    tx.invoice.findUnique.mockResolvedValue(
      lastInvoice({ createdByUserId: "user-2" }),
    );

    const response = await del();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("lastInvoiceOtherUser");
    expect(tx.company.updateMany).not.toHaveBeenCalled();
  });

  it("answers 404 when the counter is still empty", async () => {
    tx.company.findUniqueOrThrow.mockResolvedValue({ lastInvoiceNumber: 0 });

    const response = await del();

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("noInvoices");
    expect(tx.invoice.findFirst).not.toHaveBeenCalled();
  });

  it("answers 404 when no invoice carries the counter's current number", async () => {
    tx.invoice.findFirst.mockResolvedValue(null);

    const response = await del();

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("noInvoices");
  });
});
