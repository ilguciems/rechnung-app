/**
 * The hybrid document: our PDF with the e-invoice XML attached — Factur-X, which
 * is the same standard as ZUGFeRD from version 2.1 on.
 *
 * The archive rule from docs/e-invoicing.md §5 decides the design: the archived
 * file *is* the e-invoice. So the XML is never a second artifact; it is embedded
 * into the PDF before that PDF is archived, and read back out of the archived
 * bytes when a customer asks for the XML. One `sha256`, one original, and the
 * two serializations cannot drift apart.
 */

import { PDFDocument } from "@cantoo/pdf-lib";
import { InvoiceService } from "@e-invoice-eu/core";
import { toPdfCompany, toPdfInvoice } from "@/lib/pdf/invoice-data";
import { EInvoiceError, toEInvoice } from "./to-einvoice";
import { toEngineInvoice } from "./to-engine";
import type { EInvoiceDocument } from "./types";

/**
 * XRechnung as a hybrid. The engine derives the customization ID from this name,
 * so the profile in the XML and the profile claimed in the XMP always agree.
 */
export const HYBRID_FORMAT = "Factur-X-XRechnung";

/** What the engine calls the attachment; Factur-X profiles use `factur-x.xml`. */
const EINVOICE_ATTACHMENTS = ["factur-x.xml", "xrechnung.xml"];

type InvoiceRow = Parameters<typeof toPdfInvoice>[0];
type SnapshotRow = Parameters<typeof toPdfCompany>[0];

/**
 * The frozen invoice as an XRechnung. Throws `EInvoiceError` when the document
 * cannot be one — that is a decision, not a failure.
 */
export const toXRechnung = (
  invoice: InvoiceRow,
  snapshot: SnapshotRow,
): EInvoiceDocument =>
  toEInvoice({
    profile: "XRechnung",
    invoice: toPdfInvoice(invoice),
    company: toPdfCompany(snapshot),
  });

/** The same, for callers that treat "cannot be an e-invoice" as a normal state. */
export const tryToXRechnung = (
  invoice: InvoiceRow,
  snapshot: SnapshotRow,
): EInvoiceDocument | undefined => {
  try {
    return toXRechnung(invoice, snapshot);
  } catch (error) {
    if (error instanceof EInvoiceError) return undefined;

    throw error;
  }
};

/**
 * Attaches the XML to our rendered PDF.
 *
 * Returns `undefined` when the frozen document cannot be an e-invoice at all —
 * a customer without an email, a company without a tax number. That is not an
 * error: the invoice is still a valid document and goes out as a plain PDF.
 * Everything else is a bug and must not degrade silently, so it throws.
 */
export async function renderHybridInvoice({
  document,
  pdf,
}: {
  document: EInvoiceDocument;
  pdf: Uint8Array;
}) {
  try {
    // Refuses in the same way the XML route does, before any work is done.
    const invoice = toEngineInvoice(document);

    const service = new InvoiceService({
      log: () => {},
      warn: (message) => console.warn("[e-invoice]", message),
      error: (message) => console.error("[e-invoice]", message),
    });

    const output = await service.generate(invoice, {
      format: HYBRID_FORMAT,
      lang: "de",
      pdf: {
        buffer: new Uint8Array(pdf),
        filename: "invoice.pdf",
        mimetype: "application/pdf",
      },
    });

    if (typeof output === "string") {
      throw new Error("The Factur-X serializer returned XML, not a PDF");
    }

    return output;
  } catch (error) {
    if (error instanceof EInvoiceError) return undefined;

    throw error;
  }
}

/**
 * Reads the e-invoice XML back out of an archived hybrid document.
 *
 * Returns `undefined` for a plain PDF, which is what an invoice that cannot be an
 * e-invoice is archived as. The bytes returned are the ones the customer holds,
 * not a fresh rendering of the same data.
 */
export async function extractEInvoiceXml(
  pdf: Uint8Array,
): Promise<string | undefined> {
  const parsed = await PDFDocument.load(new Uint8Array(pdf));
  const attachments = parsed.getAttachments() ?? {};

  for (const attachment of Object.values(attachments)) {
    if (!EINVOICE_ATTACHMENTS.includes(attachment.name.toLowerCase())) continue;

    return new TextDecoder().decode(attachment.data);
  }

  return undefined;
}
