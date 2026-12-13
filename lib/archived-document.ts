import { renderHybridInvoice, tryToXRechnung } from "@/lib/einvoice/hybrid";
import { generateInvoicePDF } from "@/lib/pdf";
import { toPdfCompany, toPdfInvoice } from "@/lib/pdf/invoice-data";

type InvoiceRow = Parameters<typeof toPdfInvoice>[0];
type SnapshotRow = Parameters<typeof toPdfCompany>[0];

/**
 * The bytes of an invoice as they are archived and sent.
 *
 * Every dispatch path has to go through this one function. Three of them archive
 * a document — print, email, and the download that counts as print — and if one
 * of them renders the plain PDF while another attaches the XML, the same invoice
 * has two different originals depending on how it left the house (docs/e-invoicing.md
 * §5). That is exactly the drift the archive model exists to prevent, and it is
 * invisible until someone compares an emailed PDF with a downloaded one.
 *
 * The e-invoice is only attempted when the seller had the rollout switch on at
 * issue time (`CompanySnapshot.eInvoiceEnabled`, frozen with the document): a
 * company that turns the switch on later does not retroactively change documents
 * it has already issued.
 */
export async function renderArchivedInvoice(
  invoice: InvoiceRow,
  snapshot: SnapshotRow,
): Promise<Uint8Array> {
  const rendered = await generateInvoicePDF(
    toPdfInvoice(invoice),
    toPdfCompany(snapshot),
  );

  if (!snapshot.eInvoiceEnabled) return rendered;

  const eInvoice = tryToXRechnung(invoice, snapshot);

  if (!eInvoice) return rendered;

  return (
    (await renderHybridInvoice({ document: eInvoice, pdf: rendered })) ??
    rendered
  );
}
