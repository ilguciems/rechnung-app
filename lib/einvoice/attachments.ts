import { Buffer } from "node:buffer";
import { extractEInvoiceXml } from "@/lib/einvoice/hybrid";

export type InvoiceAttachment = {
  fileName: string;
  base64: string;
  contentType: string;
};

type BuildAttachmentsInput = {
  /** The archived bytes: a hybrid PDF/A-3 when the document is an e-invoice. */
  bytes: Uint8Array;
  /** The dispatch format frozen with the document. */
  format: "HYBRID" | "BOTH";
  invoiceNumber: string;
  isStorno: boolean;
};

/**
 * What an invoice email carries.
 *
 * The PDF is always the archived file itself — byte for byte what the download
 * serves and what the archive hashes. With `BOTH` the XML is read back out of
 * that same file instead of being rendered again: two renderings of the same
 * invoice could differ in a byte and still be valid, and then the customer's copy
 * and the archive's copy would be two documents.
 *
 * A document that was archived as a plain PDF (no seller data, no switch, no
 * buyer address) keeps a single attachment whatever the format says.
 */
export async function invoiceAttachments({
  bytes,
  format,
  invoiceNumber,
  isStorno,
}: BuildAttachmentsInput): Promise<InvoiceAttachment[]> {
  const pdf: InvoiceAttachment = {
    fileName: `${isStorno ? "storno" : "invoice"}-${invoiceNumber}.pdf`,
    base64: Buffer.from(bytes).toString("base64"),
    contentType: "application/pdf",
  };

  if (format !== "BOTH") return [pdf];

  const xml = await extractEInvoiceXml(bytes);

  if (!xml) return [pdf];

  return [
    pdf,
    {
      fileName: `${invoiceNumber}.xml`,
      base64: Buffer.from(xml, "utf8").toString("base64"),
      contentType: "application/xml",
    },
  ];
}
