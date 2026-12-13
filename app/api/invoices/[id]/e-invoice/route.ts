import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { getArchivedDocument } from "@/lib/document-archive";
import {
  type EInvoiceDocument,
  EInvoiceError,
  renderXRechnung,
  type XRechnungFormat,
} from "@/lib/einvoice";
import { extractEInvoiceXml, toXRechnung } from "@/lib/einvoice/hybrid";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";

/** The syntaxes the query string may name; CII is the default for German buyers. */
const FORMATS: readonly XRechnungFormat[] = ["xrechnung", "xrechnung-ubl"];

const isXRechnungFormat = (value: string): value is XRechnungFormat =>
  FORMATS.includes(value as XRechnungFormat);

/** `EInvoiceError` codes to the copy the user sees. */
const ERROR_KEYS = {
  missingSellerTaxIdentifier: "einvoiceMissingTaxIdentifier",
  missingSellerContact: "einvoiceMissingSellerContact",
  missingBuyerElectronicAddress: "einvoiceMissingBuyerElectronicAddress",
  missingLine: "einvoiceMissingLine",
  missingPrecedingInvoice: "einvoiceMissingPrecedingInvoice",
  invalidCountry: "einvoiceInvalidCountry",
} as const;

/**
 * The XML of an invoice as an XRechnung 3.0 document.
 *
 * Unlike the PDF there is no archive row: the e-invoice is a second
 * serialization of the same frozen data, it can be produced any time and it must
 * never disagree with the archived document (docs/e-invoicing.md §5).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  const { id } = await context.params;
  const session = await getAuthData();

  if (!session?.org) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const requested = new URL(req.url).searchParams.get("format") ?? "xrechnung";

  if (!isXRechnungFormat(requested)) {
    return NextResponse.json(
      { error: t("einvoiceUnsupportedFormat") },
      { status: 400 },
    );
  }

  const format = requested;

  const invoice = await prisma.invoice.findUnique({
    where: { id, companyId: session.org.companyId },
    include: {
      items: true,
      companySnapshot: true,
      stornoOf: { select: { invoiceNumber: true, createdAt: true } },
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
  }

  if (!invoice.companySnapshot) {
    return NextResponse.json(
      { error: t("companySnapshotNotFound") },
      { status: 500 },
    );
  }

  // An archived hybrid document already contains the XML the customer holds, and
  // that copy is the authoritative one: regenerating it could produce different
  // bytes than the PDF in the same archive row. Only CII exists in a Factur-X
  // file, so a UBL request is always a fresh serialization.
  const archiveType = invoice.documentType === "STORNO" ? "STORNO" : "INVOICE";
  const archived =
    format === "xrechnung"
      ? await getArchivedDocument(invoice.id, archiveType)
      : null;
  const archivedXml = archived
    ? await extractEInvoiceXml(archived.bytes)
    : undefined;

  let xml: string;

  if (archivedXml) {
    xml = archivedXml;
  } else {
    let document: EInvoiceDocument;

    try {
      document = toXRechnung(invoice, invoice.companySnapshot);
    } catch (error) {
      if (error instanceof EInvoiceError) {
        return NextResponse.json(
          { error: t(ERROR_KEYS[error.code]), code: error.code },
          { status: 409 },
        );
      }

      throw error;
    }

    xml = await renderXRechnung(document, format);
  }

  await logActivity({
    userId: session.user.id,
    organizationId: session.org.id,
    companyId: invoice.companyId,
    action: "DOWNLOAD",
    entityType: "INVOICE",
    entityId: invoice.id,
    metadata: {
      type: "invoice",
      invoiceNumber: invoice.invoiceNumber,
      format: "xml",
      einvoiceFormat: format,
      source: archivedXml ? "archive" : "generated",
    },
  });

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename=${invoice.invoiceNumber}.xml`,
    },
  });
}
