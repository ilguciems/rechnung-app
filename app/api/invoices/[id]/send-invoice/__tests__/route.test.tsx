import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  getEmailCapability: vi.fn(),
  findUnique: vi.fn(),
  getArchivedDocument: vi.fn(),
  archiveDocument: vi.fn(),
  markDispatched: vi.fn(),
  logActivity: vi.fn(),
  sendOrganizationEmail: vi.fn(),
  generateInvoicePDF: vi.fn(),
  tryToXRechnung: vi.fn(),
  renderHybridInvoice: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: { invoice: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/email-capability", () => ({
  getEmailCapability: mocks.getEmailCapability,
}));
vi.mock("@/lib/document-archive", () => ({
  getArchivedDocument: mocks.getArchivedDocument,
  archiveDocument: mocks.archiveDocument,
  markDispatched: mocks.markDispatched,
}));
vi.mock("@/lib/activity-log", () => ({ logActivity: mocks.logActivity }));
vi.mock("@/lib/pdf", () => ({ generateInvoicePDF: mocks.generateInvoicePDF }));
vi.mock("@/lib/pdf/invoice-data", () => ({
  toPdfInvoice: (invoice: unknown) => invoice,
  toPdfCompany: (company: unknown) => company,
}));
vi.mock("@/lib/einvoice/hybrid", () => ({
  tryToXRechnung: mocks.tryToXRechnung,
  renderHybridInvoice: mocks.renderHybridInvoice,
}));
vi.mock("@/utils/organization-email", () => ({
  sendOrganizationEmail: mocks.sendOrganizationEmail,
}));
vi.mock("ably", () => ({
  default: {
    Rest: class {
      channels = { get: () => ({ publish: vi.fn() }) };
    },
  },
}));

const { POST } = await import("../route");

const plainBytes = new Uint8Array([37, 80, 68, 70, 45, 80, 76, 65, 73, 78]);
const hybridBytes = new Uint8Array([37, 80, 68, 70, 45, 72, 89, 66]);

const invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  companyId: "company-1",
  documentType: "INVOICE" as const,
  dispatchChannel: null as "EMAIL" | "POST" | null,
  customerName: "Beispielkunde",
  items: [],
  companySnapshot: { id: "snap-1", eInvoiceEnabled: true },
  stornoOf: null,
};

const send = () =>
  POST(
    new Request("http://localhost/api/invoices/inv-1/send-invoice", {
      method: "POST",
      body: JSON.stringify({ to: "kunde@example.com", message: "Anbei" }),
    }),
    { params: Promise.resolve({ id: "inv-1" }) },
  );

const attachment = () =>
  Buffer.from(
    (mocks.sendOrganizationEmail.mock.calls[0] as [{ attachment: string }])[0]
      .attachment,
    "base64",
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    user: { id: "user-1", name: "Ada" },
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.getEmailCapability.mockResolvedValue({ available: true });
  mocks.findUnique.mockResolvedValue(invoice);
  mocks.getArchivedDocument.mockResolvedValue(null);
  mocks.archiveDocument.mockResolvedValue("hash");
  mocks.markDispatched.mockResolvedValue(undefined);
  mocks.logActivity.mockResolvedValue(undefined);
  mocks.sendOrganizationEmail.mockResolvedValue(undefined);
  mocks.generateInvoicePDF.mockResolvedValue(plainBytes);
  mocks.tryToXRechnung.mockReturnValue(undefined);
  mocks.renderHybridInvoice.mockResolvedValue(hybridBytes);
});

describe("POST /api/invoices/[id]/send-invoice", () => {
  it("mails and archives the e-invoice, not a plain PDF", async () => {
    // The email is the production path: if it archived the plain rendering while
    // the print path archived the hybrid, one invoice would have two originals.
    mocks.tryToXRechnung.mockReturnValue({ invoiceNumber: "INV-2026-0001" });

    expect((await send()).status).toBe(200);

    expect(attachment()).toEqual(Buffer.from(hybridBytes));
    expect(mocks.archiveDocument).toHaveBeenCalledWith(
      expect.objectContaining({ bytes: hybridBytes }),
    );
  });

  it("falls back to the plain PDF when the document cannot be one", async () => {
    expect((await send()).status).toBe(200);

    expect(attachment()).toEqual(Buffer.from(plainBytes));
    expect(mocks.renderHybridInvoice).not.toHaveBeenCalled();
  });

  it("sends the archived bytes instead of rendering again", async () => {
    mocks.getArchivedDocument.mockResolvedValue({
      bytes: hybridBytes,
      sha256: "archived-hash",
    });

    await send();

    expect(attachment()).toEqual(Buffer.from(hybridBytes));
    expect(mocks.generateInvoicePDF).not.toHaveBeenCalled();
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
  });
});
