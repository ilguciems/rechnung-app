import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ extractEInvoiceXml: vi.fn() }));

vi.mock("@/lib/einvoice/hybrid", () => ({
  extractEInvoiceXml: mocks.extractEInvoiceXml,
}));

const { invoiceAttachments } = await import("../einvoice/attachments");

const pdfBytes = new Uint8Array([37, 80, 68, 70]);
const xml = '<?xml version="1.0"?><Invoice>INV-2026-0001</Invoice>';

const build = (overrides: Record<string, unknown> = {}) =>
  invoiceAttachments({
    bytes: pdfBytes,
    format: "HYBRID",
    invoiceNumber: "INV-2026-0001",
    isStorno: false,
    ...overrides,
  } as Parameters<typeof invoiceAttachments>[0]);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.extractEInvoiceXml.mockResolvedValue(xml);
});

describe("invoiceAttachments", () => {
  it("sends the archived PDF alone in the hybrid format", async () => {
    const attachments = await build();

    expect(attachments).toEqual([
      {
        fileName: "invoice-INV-2026-0001.pdf",
        base64: Buffer.from(pdfBytes).toString("base64"),
        contentType: "application/pdf",
      },
    ]);
    // The format says "the file carries the XML", so nothing is extracted.
    expect(mocks.extractEInvoiceXml).not.toHaveBeenCalled();
  });

  it("adds the XML inside the same file, not a second rendering", async () => {
    const attachments = await build({ format: "BOTH" });

    expect(attachments).toHaveLength(2);
    expect(attachments[1]).toEqual({
      fileName: "INV-2026-0001.xml",
      base64: Buffer.from(xml, "utf8").toString("base64"),
      contentType: "application/xml",
    });
    // The XML has to come out of the archived bytes the PDF attachment carries.
    expect(mocks.extractEInvoiceXml).toHaveBeenCalledWith(pdfBytes);
  });

  it("keeps one attachment when the archived file has no XML", async () => {
    mocks.extractEInvoiceXml.mockResolvedValue(undefined);

    const attachments = await build({ format: "BOTH" });

    expect(attachments).toHaveLength(1);
    expect(attachments[0].contentType).toBe("application/pdf");
  });

  it("names a storno document as such", async () => {
    const [pdf] = await build({
      isStorno: true,
      invoiceNumber: "STO-2026-0001",
    });

    expect(pdf.fileName).toBe("storno-STO-2026-0001.pdf");
  });
});
