import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
  queryRaw: vi.fn(),
  logActivity: vi.fn(),
  getArchivedDocument: vi.fn(),
  archiveDocument: vi.fn(),
  markDispatched: vi.fn(),
  getEmailCapability: vi.fn(),
  generateInvoicePDF: vi.fn(),
  isAllowedRequestOrigin: vi.fn(),
  tryToXRechnung: vi.fn(),
  renderHybridInvoice: vi.fn(),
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
  getArchivedDocument: mocks.getArchivedDocument,
  archiveDocument: mocks.archiveDocument,
  markDispatched: mocks.markDispatched,
}));
vi.mock("@/lib/email-capability", () => ({
  getEmailCapability: mocks.getEmailCapability,
}));
vi.mock("@/lib/pdf", () => ({
  generateInvoicePDF: mocks.generateInvoicePDF,
  generateMahnungPDF: vi.fn(),
}));
vi.mock("@/lib/pdf/invoice-data", () => ({
  toPdfInvoice: (invoice: unknown) => invoice,
  toPdfCompany: (company: unknown) => company,
}));
vi.mock("@/lib/verify-request-origin", () => ({
  isAllowedRequestOrigin: mocks.isAllowedRequestOrigin,
}));
vi.mock("@/lib/einvoice/hybrid", () => ({
  tryToXRechnung: mocks.tryToXRechnung,
  renderHybridInvoice: mocks.renderHybridInvoice,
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

const archivedBytes = new Uint8Array([37, 80, 68, 70]);
const renderedBytes = new Uint8Array([37, 80, 68, 70, 45, 78, 69, 87]);
const hybridBytes = new Uint8Array([37, 80, 68, 70, 45, 72, 89, 66]);

const invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  companyId: "company-1",
  deliveryMethod: "EMAIL" as const,
  dispatchedAt: null as Date | null,
  dispatchChannel: null as "EMAIL" | "POST" | null,
  customerEmail: "kunde@example.com",
  items: [],
  companySnapshot: { id: "snap-1", eInvoiceEnabled: true },
};

const download = async () => {
  const response = await POST(
    new Request("http://localhost/api/invoices/inv-1/pdf-invoice", {
      method: "POST",
    }),
    { params: Promise.resolve({ id: "inv-1" }) },
  );

  return { response, bytes: new Uint8Array(await response.arrayBuffer()) };
};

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
  mocks.getEmailCapability.mockResolvedValue({ available: true });
  mocks.getArchivedDocument.mockResolvedValue(null);
  mocks.archiveDocument.mockResolvedValue("hash");
  mocks.markDispatched.mockResolvedValue(undefined);
  mocks.logActivity.mockResolvedValue(undefined);
  mocks.generateInvoicePDF.mockResolvedValue(renderedBytes);
  // Default: the invoice cannot be an e-invoice, so the plain PDF is the document.
  mocks.tryToXRechnung.mockReturnValue(undefined);
  mocks.renderHybridInvoice.mockResolvedValue(hybridBytes);
});

describe("POST /api/invoices/[id]/pdf-invoice", () => {
  it("answers 409 when another dispatch of the same invoice is running", async () => {
    mocks.queryRaw.mockResolvedValue([{ locked: false }]);

    const response = await POST(
      new Request("http://localhost/api/invoices/inv-1/pdf-invoice", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "inv-1" }) },
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "sendInProgress" });
    expect(mocks.generateInvoicePDF).not.toHaveBeenCalled();
  });

  it("serves the archived bytes and does not render again", async () => {
    mocks.getArchivedDocument.mockResolvedValue({
      bytes: archivedBytes,
      sha256: "archived-hash",
    });

    const { response, bytes } = await download();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(bytes).toEqual(archivedBytes);
    expect(mocks.generateInvoicePDF).not.toHaveBeenCalled();
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
    expect(mocks.markDispatched).not.toHaveBeenCalled();
  });

  it("treats a download as preview while email is usable", async () => {
    const { bytes } = await download();

    expect(bytes).toEqual(renderedBytes);
    expect(mocks.generateInvoicePDF).toHaveBeenCalledTimes(1);
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
    expect(mocks.markDispatched).not.toHaveBeenCalled();
  });

  it("dispatches by post when email is unavailable", async () => {
    mocks.getEmailCapability.mockResolvedValue({
      available: false,
      reason: "DISABLED",
    });

    const { bytes } = await download();

    expect(bytes).toEqual(renderedBytes);
    expect(mocks.archiveDocument).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceId: "inv-1", documentType: "INVOICE" }),
    );
    expect(mocks.markDispatched).toHaveBeenCalledWith(
      "inv-1",
      "POST",
      expect.anything(),
    );
  });

  it("archives the hybrid and serves exactly those bytes", async () => {
    mocks.getEmailCapability.mockResolvedValue({
      available: false,
      reason: "DISABLED",
    });
    mocks.tryToXRechnung.mockReturnValue({ invoiceNumber: "INV-2026-0001" });

    const { bytes } = await download();

    // The original the customer receives *is* the e-invoice (§5): one artifact,
    // one hash, and the preview shows what went into the archive.
    expect(bytes).toEqual(hybridBytes);
    expect(mocks.archiveDocument).toHaveBeenCalledWith(
      expect.objectContaining({ bytes: hybridBytes }),
    );
  });

  it("previews the hybrid without archiving it", async () => {
    mocks.tryToXRechnung.mockReturnValue({ invoiceNumber: "INV-2026-0001" });

    const { bytes } = await download();

    expect(bytes).toEqual(hybridBytes);
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
  });

  it("keeps a plain PDF when the invoice cannot be an e-invoice", async () => {
    mocks.getEmailCapability.mockResolvedValue({
      available: false,
      reason: "DISABLED",
    });

    const { bytes } = await download();

    expect(bytes).toEqual(renderedBytes);
    expect(mocks.renderHybridInvoice).not.toHaveBeenCalled();
  });
});
