import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  getEmailCapability: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
  queryRaw: vi.fn(),
  getArchivedDocument: vi.fn(),
  archiveDocument: vi.fn(),
  markDispatched: vi.fn(),
  logActivity: vi.fn(),
  sendOrganizationEmail: vi.fn(),
  generateInvoicePDF: vi.fn(),
  tryToXRechnung: vi.fn(),
  renderHybridInvoice: vi.fn(),
  extractEInvoiceXml: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: { $transaction: mocks.transaction },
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
  extractEInvoiceXml: mocks.extractEInvoiceXml,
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
  companySnapshot: {
    id: "snap-1",
    eInvoiceEnabled: true,
    eInvoiceFormat: "HYBRID",
  },
  stornoOf: null,
};

const send = () =>
  POST(
    new Request("http://localhost/api/invoices/inv-1/send-invoice", {
      method: "POST",
      body: JSON.stringify({
        to: "kunde@example.com",
        subject: "Rechnung INV-2026-0001",
        html: "<p>Anbei</p>",
      }),
    }),
    { params: Promise.resolve({ id: "inv-1" }) },
  );

type SentAttachment = {
  fileName: string;
  base64: string;
  contentType: string;
};

const attachments = () =>
  (
    mocks.sendOrganizationEmail.mock.calls[0] as [
      { attachments: SentAttachment[] },
    ]
  )[0].attachments;

const attachment = () => Buffer.from(attachments()[0].base64, "base64");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    user: { id: "user-1", name: "Ada" },
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.getEmailCapability.mockResolvedValue({ available: true });
  mocks.findUnique.mockResolvedValue(invoice);
  mocks.queryRaw.mockResolvedValue([{ locked: true }]);
  mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn({
      $queryRaw: mocks.queryRaw,
      invoice: { findUnique: mocks.findUnique },
    }),
  );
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

  it("adds the XML as a second attachment in the BOTH format", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      companySnapshot: { ...invoice.companySnapshot, eInvoiceFormat: "BOTH" },
    });
    mocks.getArchivedDocument.mockResolvedValue({
      bytes: hybridBytes,
      sha256: "archived-hash",
    });
    mocks.extractEInvoiceXml.mockResolvedValue("<Invoice />");

    expect((await send()).status).toBe(200);

    const sent = attachments();
    expect(sent.map((file) => file.fileName)).toEqual([
      "invoice-INV-2026-0001.pdf",
      "INV-2026-0001.xml",
    ]);
    expect(sent[1].contentType).toBe("application/xml");
    // Extracted from the archived file, so the two copies cannot disagree.
    expect(mocks.extractEInvoiceXml).toHaveBeenCalledWith(hybridBytes);
  });

  it("answers 409 and mails nothing when another dispatch holds the lock", async () => {
    mocks.queryRaw.mockResolvedValue([{ locked: false }]);

    const response = await send();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "sendInProgress" });
    expect(mocks.sendOrganizationEmail).not.toHaveBeenCalled();
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
  });

  it("keeps one attachment when the format is BOTH but the PDF carries no XML", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      companySnapshot: { ...invoice.companySnapshot, eInvoiceFormat: "BOTH" },
    });
    mocks.extractEInvoiceXml.mockResolvedValue(undefined);

    await send();

    expect(attachments()).toHaveLength(1);
  });

  it("sends the sanitized HTML document and a plain-text fallback", async () => {
    expect((await send()).status).toBe(200);

    const sent = (
      mocks.sendOrganizationEmail.mock.calls[0] as [
        { subject: string; html: string; text: string },
      ]
    )[0];
    expect(sent.subject).toBe("Rechnung INV-2026-0001");
    expect(sent.html).toContain("<!DOCTYPE html>");
    expect(sent.html).toContain("<p>Anbei</p>");
    expect(sent.text).toBe("Anbei");
  });

  it("rejects a payload without an HTML body", async () => {
    const response = await POST(
      new Request("http://localhost/api/invoices/inv-1/send-invoice", {
        method: "POST",
        body: JSON.stringify({
          to: "kunde@example.com",
          subject: "Rechnung INV-2026-0001",
          message: "Anbei",
        }),
      }),
      { params: Promise.resolve({ id: "inv-1" }) },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalidEmailPayload" });
    expect(mocks.sendOrganizationEmail).not.toHaveBeenCalled();
    expect(mocks.archiveDocument).not.toHaveBeenCalled();
  });

  it("answers 401 before looking at the payload", async () => {
    mocks.getAuthData.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/invoices/inv-1/send-invoice", {
        method: "POST",
        body: "{not json",
      }),
      { params: Promise.resolve({ id: "inv-1" }) },
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
