import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
  queryRaw: vi.fn(),
  logActivity: vi.fn(),
  archiveDocument: vi.fn(),
  markDispatched: vi.fn(),
  generateInvoicePDF: vi.fn(),
  tryToXRechnung: vi.fn(),
  renderHybridInvoice: vi.fn(),
  isAllowedRequestOrigin: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: { $transaction: mocks.transaction },
}));
vi.mock("@/lib/activity-log", () => ({
  logActivity: mocks.logActivity,
}));
vi.mock("@/lib/document-archive", () => ({
  archiveDocument: mocks.archiveDocument,
  markDispatched: mocks.markDispatched,
}));
vi.mock("@/lib/pdf", () => ({
  generateInvoicePDF: mocks.generateInvoicePDF,
}));
vi.mock("@/lib/pdf/invoice-data", () => ({
  toPdfInvoice: (invoice: unknown) => invoice,
  toPdfCompany: (company: unknown) => company,
}));
vi.mock("@/lib/einvoice/hybrid", () => ({
  tryToXRechnung: mocks.tryToXRechnung,
  renderHybridInvoice: mocks.renderHybridInvoice,
}));
vi.mock("@/lib/verify-request-origin", () => ({
  isAllowedRequestOrigin: mocks.isAllowedRequestOrigin,
}));
vi.mock("ably", () => ({
  default: {
    Rest: class {
      channels = {
        get: () => ({ publish: vi.fn().mockResolvedValue(undefined) }),
      };
    },
  },
}));

const { POST } = await import("../route");

const renderedBytes = new Uint8Array([37, 80, 68, 70, 45, 78, 69, 87]);
const hybridBytes = new Uint8Array([37, 80, 68, 70, 45, 72, 89, 66]);

const invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  companyId: "company-1",
  documentType: "INVOICE" as const,
  dispatchedAt: null as Date | null,
  items: [],
  companySnapshot: { id: "snap-1", eInvoiceEnabled: true },
};

const dispatch = async () =>
  POST(
    new Request("http://localhost/api/invoices/inv-1/dispatch", {
      method: "POST",
    }),
    { params: Promise.resolve({ id: "inv-1" }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    user: { id: "user-1", name: "Ada" },
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.isAllowedRequestOrigin.mockReturnValue(true);
  mocks.findUnique.mockResolvedValue(invoice);
  mocks.queryRaw.mockResolvedValue([{ locked: true }]);
  mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn({
      $queryRaw: mocks.queryRaw,
      invoice: { findUnique: mocks.findUnique },
    }),
  );
  mocks.archiveDocument.mockResolvedValue("hash-1");
  mocks.markDispatched.mockResolvedValue(undefined);
  mocks.logActivity.mockResolvedValue(undefined);
  mocks.generateInvoicePDF.mockResolvedValue(renderedBytes);
  mocks.tryToXRechnung.mockReturnValue(undefined);
  mocks.renderHybridInvoice.mockResolvedValue(hybridBytes);
});

describe("POST /api/invoices/[id]/dispatch", () => {
  it("returns the document that was just archived", async () => {
    const response = await dispatch();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain(
      'attachment; filename="invoice-INV-2026-0001.pdf"',
    );
    expect(response.headers.get("x-document-sha256")).toBe("hash-1");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(renderedBytes);
  });

  it("archives and marks the invoice in the same action", async () => {
    await dispatch();

    expect(mocks.archiveDocument).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceId: "inv-1", documentType: "INVOICE" }),
    );
    expect(mocks.markDispatched).toHaveBeenCalledWith(
      "inv-1",
      "POST",
      expect.anything(),
    );
  });

  it("records both the status change and the produced file", async () => {
    await dispatch();

    const actions = mocks.logActivity.mock.calls.map(([entry]) => entry.action);

    expect(actions).toEqual(["UPDATE", "DOWNLOAD"]);
  });

  it("archives a storno document under its own type", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      documentType: "STORNO",
    });

    await dispatch();

    expect(mocks.archiveDocument).toHaveBeenCalledWith(
      expect.objectContaining({ documentType: "STORNO" }),
    );
  });

  it("archives the hybrid, not a plain PDF", async () => {
    // Every dispatch path has to archive the same original; the email route is
    // the one production actually uses.
    mocks.tryToXRechnung.mockReturnValue({ invoiceNumber: "INV-2026-0001" });

    const response = await dispatch();

    expect(new Uint8Array(await response.arrayBuffer())).toEqual(hybridBytes);
    expect(mocks.archiveDocument).toHaveBeenCalledWith(
      expect.objectContaining({ bytes: hybridBytes }),
    );
  });

  it("answers 409 when another dispatch of the same invoice is running", async () => {
    mocks.queryRaw.mockResolvedValue([{ locked: false }]);

    const response = await dispatch();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "sendInProgress" });
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
    expect(mocks.markDispatched).not.toHaveBeenCalled();
  });

  it("refuses to dispatch an invoice that is already out", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      dispatchedAt: new Date("2026-12-01T00:00:00Z"),
    });

    const response = await dispatch();

    expect(response.status).toBe(409);
    expect(mocks.generateInvoicePDF).not.toHaveBeenCalled();
    expect(mocks.markDispatched).not.toHaveBeenCalled();
  });
});
