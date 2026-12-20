import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { EInvoiceCompanyInput } from "@/lib/einvoice";
import { renderXRechnung, toEInvoice } from "@/lib/einvoice";

/**
 * Renders the e-invoices the app can issue, in both syntaxes, for the KoSIT
 * validator in CI:
 *
 *   pnpm exec tsx scripts/render-einvoice-fixtures.ts .xml-fixtures
 *   java -jar validator.jar -r config -s config/scenarios.xml \
 *     -o out -h .xml-fixtures/*.xml
 *
 * The cases are the ones that break a mapper: a taxed invoice with two rates, a
 * §19 invoice paid in advance (so nothing is due), a storno, which is a credit
 * note with a reference to the original, a Leitweg-ID as the buyer's electronic
 * address and a reverse charge invoice with its storno (category AE, BT-48,
 * BG-15 delivery address). Each is rendered as CII and as UBL because the
 * receiver decides which syntax it can read.
 *
 * The data is synthetic and mirrors `render-pdf-fixtures.ts`, so the PDF and the
 * XML describe the same imaginary company.
 */
const company: EInvoiceCompanyInput = {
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
  ustId: "DE123456789",
  steuernummer: "123/123/123",
  handelsregisternummer: null,
  isSubjectToVAT: true,
};

const invoice = {
  invoiceNumber: "INV-2026-0001",
  createdAt: new Date("2026-01-02T09:00:00Z"),
  documentType: "INVOICE" as const,
  customerName: "Beispielkunde",
  customerStreet: "Kundenstraße",
  customerHouseNumber: "1",
  customerAddressSupplement: "c/o Buchhaltung",
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  customerEmail: "kunde@example.com",
  buyerReference: "Leitweg-ID 04011000-12345-34",
  // BT-72: the work was done in the previous month, which is the case the field
  // exists for; the validator has to accept the delivery group as well.
  serviceDate: new Date("2025-12-28T00:00:00Z"),
};

const cases = [
  {
    name: "invoice",
    document: toEInvoice({
      profile: "XRechnung",
      company,
      invoice: {
        ...invoice,
        items: [
          {
            description: "Beratung",
            quantity: 12.5,
            unitPrice: 95,
            taxRate: 19,
            unitCode: "HUR",
          },
          {
            description: "Fachliteratur",
            quantity: 2,
            unitPrice: 39.9,
            taxRate: 7,
            unitCode: "C62",
          },
        ],
      },
    }),
  },
  {
    name: "paid-at-issue",
    document: toEInvoice({
      profile: "XRechnung",
      company: { ...company, isSubjectToVAT: false, ustId: null },
      invoice: {
        ...invoice,
        invoiceNumber: "INV-2026-0002",
        paidAtIssue: true,
        paymentMethod: "Vorkasse",
        items: [{ description: "Beratung", quantity: 3, unitPrice: 120 }],
      },
    }),
  },
  {
    name: "storno",
    document: toEInvoice({
      profile: "XRechnung",
      company,
      invoice: {
        ...invoice,
        invoiceNumber: "STO-2026-0001",
        documentType: "STORNO",
        items: [
          { description: "Beratung", quantity: -1, unitPrice: 95, taxRate: 19 },
        ],
        stornoOf: {
          invoiceNumber: "INV-2026-0001",
          createdAt: invoice.createdAt,
        },
      },
    }),
  },
  {
    // Phase 9: a Leitweg-ID as the buyer's electronic address (BT-49, scheme
    // 0204) and a supplier number the buyer assigned as the seller identifier
    // (BT-29) — both must survive the KoSIT validator.
    name: "leitweg-id",
    document: toEInvoice({
      profile: "XRechnung",
      company,
      invoice: {
        ...invoice,
        invoiceNumber: "INV-2026-0003",
        customerElectronicAddress: "04011000-12345-34",
        customerElectronicAddressScheme: "0204",
        sellerIdentifier: "SUPPLIER-42",
        items: [
          { description: "Beratung", quantity: 2, unitPrice: 95, taxRate: 19 },
        ],
      },
    }),
  },
  {
    // Phase 10: reverse charge (§13b UStG) — category AE on every line with
    // rate 0, the exemption reason as BT-120, the buyer's VAT identifier
    // (BT-48) and the delivery address (BG-15), which XRechnung BR-DE-10/11
    // rejects unless it carries city and post code.
    name: "reverse-charge",
    document: toEInvoice({
      profile: "XRechnung",
      company,
      invoice: {
        ...invoice,
        invoiceNumber: "INV-2026-0004",
        taxTreatment: "REVERSE_CHARGE",
        customerVatId: "DE123456789",
        items: [
          {
            description: "Bauleistung",
            quantity: 8,
            unitPrice: 65,
            taxRate: 19,
            unitCode: "HUR",
          },
        ],
      },
    }),
  },
  {
    // A storno of a reverse charge invoice keeps the treatment: still category
    // AE and still the buyer's VAT identifier.
    name: "reverse-charge-storno",
    document: toEInvoice({
      profile: "XRechnung",
      company,
      invoice: {
        ...invoice,
        invoiceNumber: "STO-2026-0002",
        documentType: "STORNO",
        taxTreatment: "REVERSE_CHARGE",
        customerVatId: "DE123456789",
        items: [
          {
            description: "Bauleistung",
            quantity: -8,
            unitPrice: 65,
            taxRate: 19,
            unitCode: "HUR",
          },
        ],
        stornoOf: {
          invoiceNumber: "INV-2026-0004",
          createdAt: invoice.createdAt,
        },
      },
    }),
  },
];

const outDir = path.resolve(process.argv[2] ?? ".xml-fixtures");
mkdirSync(outDir, { recursive: true });

for (const { name, document } of cases) {
  for (const format of ["xrechnung", "xrechnung-ubl"] as const) {
    const xml = await renderXRechnung(document, format);
    const file = `${name}-${format}.xml`;

    writeFileSync(path.join(outDir, file), xml);
    console.log(`${file}  ${xml.length} bytes`);
  }
}
