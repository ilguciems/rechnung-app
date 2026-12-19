import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findUnique: vi.fn(),
  logActivity: vi.fn(),
  renderXRechnung: vi.fn(),
  getArchivedDocument: vi.fn(),
  extractEInvoiceXml: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: { invoice: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/activity-log", () => ({ logActivity: mocks.logActivity }));
vi.mock("@/lib/document-archive", () => ({
  getArchivedDocument: mocks.getArchivedDocument,
}));
vi.mock("@/lib/einvoice", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/einvoice")>("@/lib/einvoice");

  return { ...actual, renderXRechnung: mocks.renderXRechnung };
});
vi.mock("@/lib/einvoice/hybrid", async () => {
  const actual = await vi.importActual<typeof import("@/lib/einvoice/hybrid")>(
    "@/lib/einvoice/hybrid",
  );

  return { ...actual, extractEInvoiceXml: mocks.extractEInvoiceXml };
});

const { GET } = await import("../route");

const snapshot = {
  name: "Beispielfirma",
  street: "Beispielweg",
  houseNumber: "11",
  addressSupplement: null,
  zipCode: "40670",
  city: "Meerbusch",
  country: "DE",
  phone: "+49 179 0000000",
  email: "beispiel@example.com",
  contactPoint: "Buchhaltung",
  iban: "DE89 3704 0044 0532 0130 00",
  bic: "INGDDEFFXXX",
  bank: "ING",
  logoUrl: null,
  isSubjectToVAT: true,
  firstTaxRate: null,
  secondTaxRate: null,
  legalForm: "KLEINGEWERBE",
  steuernummer: "123/123/123",
  ustId: null,
  handelsregisternummer: null,
  eInvoiceEnabled: true,
  companyId: "company-1",
};

const invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  companyId: "company-1",
  documentType: "INVOICE" as const,
  status: "OPEN" as const,
  paidAtIssue: false,
  paymentMethod: null,
  buyerReference: null,
  createdAt: new Date("2026-01-02T09:00:00Z"),
  customerName: "Beispielkunde",
  customerStreet: "Kundenstraße",
  customerHouseNumber: "7a",
  customerAddressSupplement: null,
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  customerEmail: "kunde@example.com",
  items: [
    {
      description: "Beratung",
      quantity: 1,
      unitPrice: 119,
      taxRate: 19,
    },
  ],
  companySnapshot: snapshot,
  stornoOf: null,
};

const request = (url = "http://localhost/api/invoices/inv-1/e-invoice") =>
  GET(new Request(url), { params: Promise.resolve({ id: "inv-1" }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    user: { id: "user-1", name: "Ada" },
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.findUnique.mockResolvedValue(invoice);
  mocks.renderXRechnung.mockResolvedValue("<xml />");
  mocks.logActivity.mockResolvedValue(undefined);
  mocks.getArchivedDocument.mockResolvedValue(null);
  mocks.extractEInvoiceXml.mockResolvedValue(undefined);
});

describe("GET /api/invoices/[id]/e-invoice", () => {
  it("rejects a request without a session", async () => {
    mocks.getAuthData.mockResolvedValue(null);

    const response = await request();

    expect(response.status).toBe(401);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a member without an organisation", async () => {
    mocks.getAuthData.mockResolvedValue({
      user: { id: "user-1" },
      org: null,
    });

    expect((await request()).status).toBe(401);
  });

  it("answers 404 for an invoice of another company", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await request();

    expect(response.status).toBe(404);
    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inv-1", companyId: "company-1" },
      }),
    );
  });

  it("serves the XML and records the download", async () => {
    const response = await request();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "application/xml; charset=utf-8",
    );
    expect(await response.text()).toBe("<xml />");
    expect(mocks.renderXRechnung).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceNumber: "INV-2026-0001" }),
      "xrechnung",
    );
    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "DOWNLOAD",
        metadata: expect.objectContaining({ format: "xml" }),
      }),
    );
  });

  it("passes the requested syntax on", async () => {
    await request(
      "http://localhost/api/invoices/inv-1/e-invoice?format=xrechnung-ubl",
    );

    expect(mocks.renderXRechnung).toHaveBeenCalledWith(
      expect.anything(),
      "xrechnung-ubl",
    );
  });

  it("rejects an unknown format", async () => {
    const response = await request(
      "http://localhost/api/invoices/inv-1/e-invoice?format=zugferd",
    );

    expect(response.status).toBe(400);
    expect(mocks.renderXRechnung).not.toHaveBeenCalled();
  });

  it("answers 409 with the reason when the data cannot become an XRechnung", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      companySnapshot: { ...snapshot, steuernummer: null },
    });

    const response = await request();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "einvoiceMissingTaxIdentifier",
      code: "missingSellerTaxIdentifier",
    });
    expect(mocks.renderXRechnung).not.toHaveBeenCalled();
  });

  it("answers 409 for a private customer (B2C)", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      customerIsBusiness: false,
    });

    const response = await request();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "einvoicePrivateCustomer",
      code: "privateCustomer",
    });
    expect(mocks.renderXRechnung).not.toHaveBeenCalled();
  });

  it("refuses to invent an e-invoice for a document issued without one", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      companySnapshot: { ...snapshot, eInvoiceEnabled: false },
    });

    const response = await request();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "einvoiceNotEnabled" });
    expect(mocks.renderXRechnung).not.toHaveBeenCalled();
  });

  it("still serves the XML an archived hybrid already holds", async () => {
    mocks.findUnique.mockResolvedValue({
      ...invoice,
      companySnapshot: { ...snapshot, eInvoiceEnabled: false },
    });
    mocks.getArchivedDocument.mockResolvedValue({ bytes: new Uint8Array([1]) });
    mocks.extractEInvoiceXml.mockResolvedValue("<archived />");

    const response = await request();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<archived />");
    expect(mocks.renderXRechnung).not.toHaveBeenCalled();
  });

  it("answers 500 when the frozen company data is missing", async () => {
    mocks.findUnique.mockResolvedValue({ ...invoice, companySnapshot: null });

    expect((await request()).status).toBe(500);
  });

  it("serves the XML out of the archived hybrid document", async () => {
    // The archived bytes are the original the customer holds, so they win over
    // a fresh rendering that could differ in a byte.
    mocks.getArchivedDocument.mockResolvedValue({
      bytes: new Uint8Array([37, 80, 68, 70]),
      sha256: "hash",
    });
    mocks.extractEInvoiceXml.mockResolvedValue("<archived />");

    const response = await request();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<archived />");
    expect(mocks.getArchivedDocument).toHaveBeenCalledWith("inv-1", "INVOICE");
    expect(mocks.renderXRechnung).not.toHaveBeenCalled();
    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ source: "archive" }),
      }),
    );
  });

  it("renders fresh when the archived document is a plain PDF", async () => {
    mocks.getArchivedDocument.mockResolvedValue({
      bytes: new Uint8Array([37, 80, 68, 70]),
      sha256: "hash",
    });

    expect(await (await request()).text()).toBe("<xml />");
    expect(mocks.renderXRechnung).toHaveBeenCalled();
  });

  it("renders UBL even when a CII copy is archived", async () => {
    // A Factur-X file only ever carries CII, so UBL cannot come from the archive.
    mocks.getArchivedDocument.mockResolvedValue({
      bytes: new Uint8Array([37, 80, 68, 70]),
      sha256: "hash",
    });

    const response = await request(
      "http://localhost/api/invoices/inv-1/e-invoice?format=xrechnung-ubl",
    );

    expect(await response.text()).toBe("<xml />");
    expect(mocks.extractEInvoiceXml).not.toHaveBeenCalled();
  });
});
