import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  extractEInvoiceXml,
  renderHybridInvoice,
  toXRechnung,
} from "@/lib/einvoice/hybrid";
import { computeInvoiceTotals } from "@/lib/invoice-totals";
import { generateInvoicePDF, generateMahnungPDF } from "@/lib/pdf";

/**
 * Renders one document of each kind the app prints, for inspection and for the
 * PDF/A gate in CI:
 *
 *   pnpm exec tsx scripts/render-pdf-fixtures.ts .pdf-fixtures
 *   docker run --rm -v "$PWD/.pdf-fixtures:/data" verapdf/cli \
 *     -f 3b --format text --verbose /data/*.pdf
 *
 * `long-invoice.pdf` is there because pagination is where layout breaks: it
 * spills over several pages, exercises the row-height estimate with wrapped
 * descriptions and makes sure the totals never land behind an empty table
 * header.
 *
 * `hybrid-invoice.pdf` is the document the archive actually holds once an
 * invoice can be an e-invoice: the same PDF with the XRechnung XML attached.
 * Both gates apply to it, so the XML is written next to it as
 * `hybrid-invoice.xml` for the XRechnung validator.
 *
 * The data below is synthetic. A fixture that drifts into looking like a real
 * customer is a fixture nobody dares to change.
 */
const company = {
  name: "Beispielfirma",
  street: "Beispielweg",
  houseNumber: "11",
  addressSupplement: "Hinterhaus",
  zipCode: "40670",
  city: "Meerbusch",
  country: "DE",
  phone: "+49 179 0000000",
  email: "beispiel@example.com",
  contactPoint: "Buchhaltung",
  iban: "DE89370400440532013000",
  bic: "INGDDEFFXXX",
  bank: "Beispielbank",
  isSubjectToVAT: false,
  firstTaxRate: 19,
  secondTaxRate: 7,
  legalForm: "KLEINGEWERBE",
  logoUrl: null,
  steuernummer: "123/123/123",
  ustId: null,
  handelsregisternummer: null,
};

const invoice = {
  id: "fixture-invoice",
  invoiceNumber: "INV-2026-0001",
  customerNumber: "KND-0001",
  createdAt: new Date("2026-01-02T09:00:00Z"),
  status: "OPEN",
  paidAtIssue: false,
  paidAt: null,
  paymentMethod: null,
  deliveryMethod: "POST",
  documentType: "INVOICE",
  stornoOf: null,
  firstReminderSentAt: null,
  secondReminderSentAt: null,
  thirdReminderSentAt: null,
  customerName: "Beispielkunde",
  customerStreet: "Kundenstraße",
  customerHouseNumber: "1",
  customerAddressSupplement: "c/o Buchhaltung",
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  customerEmail: "kunde@example.com",
  customerPhone: null,
  // BT-72: a December job invoiced in January, so the page has to show the date.
  serviceDate: new Date("2025-12-28T00:00:00Z"),
  items: [
    {
      description: "Beratung",
      quantity: 1,
      unitPrice: 12,
      taxRate: null,
      unitCode: "HUR",
    },
    {
      description: "Material",
      quantity: 2,
      unitPrice: 23.67,
      taxRate: 19,
      unitCode: "C62",
    },
  ],
};

const outDir = path.resolve(process.argv[2] ?? ".pdf-fixtures");
mkdirSync(outDir, { recursive: true });

const write = (name: string, bytes: Uint8Array) => {
  writeFileSync(path.join(outDir, name), bytes);
  console.log(`${name}  ${bytes.length} bytes`);
};

write(
  "invoice.pdf",
  await generateInvoicePDF(invoice as never, company as never),
);

// §13b UStG: the page shows no VAT column, prints the reverse charge note and
// names the buyer's VAT identifier — on a company that otherwise charges VAT.
write(
  "reverse-charge.pdf",
  await generateInvoicePDF(
    {
      ...invoice,
      invoiceNumber: "INV-2026-0003",
      customerVatId: "DE123456789",
      taxTreatment: "REVERSE_CHARGE",
      items: invoice.items.map((item) => ({ ...item, taxRate: 19 })),
    } as never,
    { ...company, isSubjectToVAT: true, ustId: "DE123456789" } as never,
  ),
);

write(
  "storno.pdf",
  await generateInvoicePDF(
    {
      ...invoice,
      invoiceNumber: "STO-2026-0001",
      documentType: "STORNO",
      status: "ISSUED",
      items: invoice.items.map((item) => ({
        ...item,
        quantity: -item.quantity,
      })),
      stornoOf: {
        invoiceNumber: "INV-2026-0001",
        createdAt: invoice.createdAt,
      },
    } as never,
    company as never,
  ),
);

write(
  "mahnung.pdf",
  await generateMahnungPDF(invoice as never, company as never),
);

write(
  "long-invoice.pdf",
  await generateInvoicePDF(
    {
      ...invoice,
      invoiceNumber: "INV-2026-0002",
      items: Array.from({ length: 40 }, (_, index) => ({
        description:
          index % 4 === 0
            ? `Position ${index + 1} mit einer längeren Beschreibung, die über mehrere Zeilen umbricht`
            : `Position ${index + 1}`,
        quantity: index + 1,
        unitPrice: 10 + index,
        taxRate: null,
        // Cycle through every unit so the long document prints all abbreviations.
        unitCode: ["C62", "HUR", "DAY", "LS"][index % 4],
      })),
    } as never,
    company as never,
  ),
);

// The hybrid is the document the archive will hold, so it needs both gates: the
// PDF has to stay PDF/A-3B and the XML inside it has to pass the XRechnung
// validator. The XML is written out next to it for the second gate.
const writeHybrid = async (name: string, row: Record<string, unknown>) => {
  const pdf = await generateInvoicePDF(row as never, company as never);
  const document = toXRechnung(row as never, company as never);
  const hybrid = await renderHybridInvoice({ document, pdf });

  if (!hybrid) {
    throw new Error(`${name}: the fixture has to be issuable as an e-invoice`);
  }

  write(`${name}.pdf`, hybrid);

  const xml = await extractEInvoiceXml(hybrid);

  if (!xml) {
    throw new Error(`${name}.pdf carries no e-invoice XML`);
  }

  writeFileSync(path.join(outDir, `${name}.xml`), xml);
  console.log(`${name}.xml  ${xml.length} bytes`);

  return { document, xml };
};

await writeHybrid("hybrid-invoice", invoice);

// A credit note is the case where the two representations can silently disagree:
// the page prints the reversal with a minus, while EN 16931 forbids a negative
// quantity (BR-27) and the XML therefore carries positive amounts. Same document,
// same numbers, opposite sign - so the magnitudes have to match.
const storno = {
  ...invoice,
  invoiceNumber: "STO-2026-0001",
  status: "ISSUED",
  documentType: "STORNO",
  items: invoice.items.map((item) => ({ ...item, quantity: -item.quantity })),
  stornoOf: { invoiceNumber: "INV-2026-0001", createdAt: invoice.createdAt },
};

const { document: stornoDocument } = await writeHybrid("hybrid-storno", storno);
const printed = computeInvoiceTotals(storno.items as never, {
  isSubjectToVAT: company.isSubjectToVAT,
});
const difference = Math.abs(
  stornoDocument.totals.payableAmount - Math.abs(printed.grossTotal),
);

console.log(
  `storno totals: page ${printed.grossTotal.toFixed(2)}, xml ${stornoDocument.totals.payableAmount.toFixed(2)}`,
);

if (difference > 0.005) {
  throw new Error(
    `The credit note page and its XML disagree by ${difference.toFixed(2)}`,
  );
}

if (
  stornoDocument.documentTypeCode !== "381" ||
  stornoDocument.precedingInvoice?.number !== "INV-2026-0001"
) {
  throw new Error("The credit note lost its type code or its reference");
}
