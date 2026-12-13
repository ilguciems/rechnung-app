import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import {
  extractEInvoiceXml,
  renderHybridInvoice,
  toXRechnung,
  tryToXRechnung,
} from "../einvoice/hybrid";

/**
 * The engine that attaches the XML is not exercised here: it builds its own
 * buffers with `TextEncoder`, and under jsdom that meets the cross-realm
 * `instanceof Uint8Array` trap. `scripts/render-pdf-fixtures.ts` renders the real
 * hybrid and CI runs veraPDF and the XRechnung validator over it, which is the
 * stronger check anyway. What is tested here is our own logic around it: the walk
 * over the embedded-file tree, and the refusal path.
 */

const company = (overrides: Record<string, unknown> = {}) => ({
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
  logoUrl: null,
  isSubjectToVAT: false,
  firstTaxRate: 19,
  secondTaxRate: 7,
  legalForm: "KLEINGEWERBE",
  steuernummer: "123/123/123",
  ustId: null,
  handelsregisternummer: null,
  ...overrides,
});

const invoice = (overrides: Record<string, unknown> = {}) => ({
  id: "inv-1",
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
  customerAddressSupplement: null,
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  customerEmail: "kunde@example.com",
  customerPhone: null,
  buyerReference: null,
  items: [
    { description: "Beratung", quantity: 1, unitPrice: 119, taxRate: 19 },
  ],
  ...overrides,
});

const XML =
  '<?xml version="1.0"?><rsm:CrossIndustryInvoice>INV-2026-0001</rsm:CrossIndustryInvoice>';

/** `flat` is the tree the engine writes; `kids` is the nested variant a reader must also handle. */
type Attachment = {
  name: string;
  xml: string;
  tree?: "flat" | "kids";
  compressed?: boolean;
};

/**
 * Builds the structure a reader has to walk: catalog → `/Names` →
 * `/EmbeddedFiles` → `/Names` pairs or `/Kids` → file spec → `/EF` → `/F`.
 */
const pdfWith = async (attachments: Attachment[] = []) => {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([595, 842]);

  const { context } = pdfDoc;

  const filespecOf = ({ name, xml, compressed = true }: Attachment) => {
    // The string overload is not a shortcut: `TextEncoder` in jsdom produces a
    // different `Uint8Array` class than pdf-lib expects.
    const data = context.register(
      compressed
        ? context.flateStream(xml, { Type: "EmbeddedFile" })
        : context.stream(xml, { Type: "EmbeddedFile" }),
    );

    return context.register(
      context.obj({
        Type: "Filespec",
        F: PDFString.of(name),
        UF: PDFString.of(name),
        EF: context.obj({ F: data }),
      }),
    );
  };

  const namesOf = (group: Attachment[]) =>
    context.obj(
      group.flatMap((attachment) => [
        PDFString.of(attachment.name),
        filespecOf(attachment),
      ]),
    );

  const flat = attachments.filter((a) => (a.tree ?? "flat") === "flat");
  const nested = attachments.filter((a) => a.tree === "kids");

  const tree = nested.length
    ? context.register(
        context.obj({
          Kids: context.obj([
            ...(flat.length
              ? [context.register(context.obj({ Names: namesOf(flat) }))]
              : []),
            context.register(context.obj({ Names: namesOf(nested) })),
          ]),
        }),
      )
    : flat.length
      ? context.register(context.obj({ Names: namesOf(flat) }))
      : undefined;

  if (tree) {
    pdfDoc.catalog.set(
      PDFName.of("Names"),
      context.obj({ EmbeddedFiles: tree }),
    );
  }

  return pdfDoc.save();
};

describe("extractEInvoiceXml", () => {
  it("reads the Factur-X attachment out of the archived bytes", async () => {
    const pdf = await pdfWith([{ name: "factur-x.xml", xml: XML }]);

    expect(await extractEInvoiceXml(pdf)).toBe(XML);
  });

  it("recognises the attachment name the engine uses for XRechnung", async () => {
    const pdf = await pdfWith([{ name: "xrechnung.xml", xml: XML }]);

    expect(await extractEInvoiceXml(pdf)).toBe(XML);
  });

  it("walks a nested name tree", async () => {
    const pdf = await pdfWith([
      { name: "notes.txt", xml: "not an invoice", tree: "kids" },
      { name: "xrechnung.xml", xml: XML, tree: "kids" },
    ]);

    expect(await extractEInvoiceXml(pdf)).toBe(XML);
  });

  it("finds an uncompressed attachment too", async () => {
    const pdf = await pdfWith([
      { name: "xrechnung.xml", xml: XML, compressed: false },
    ]);

    expect(await extractEInvoiceXml(pdf)).toBe(XML);
  });

  it("says nothing about a plain PDF", async () => {
    expect(await extractEInvoiceXml(await pdfWith())).toBeUndefined();
  });

  it("ignores attachments that are not the e-invoice", async () => {
    const pdf = await pdfWith([{ name: "notes.txt", xml: "not an invoice" }]);

    expect(await extractEInvoiceXml(pdf)).toBeUndefined();
  });
});

describe("tryToXRechnung", () => {
  it("returns the document when the invoice can be an e-invoice", () => {
    expect(toXRechnung(invoice() as never, company() as never)).toMatchObject({
      invoiceNumber: "INV-2026-0001",
      documentTypeCode: "380",
    });
  });

  it("returns nothing when the company has no tax identifier", () => {
    // Not an error: the invoice is still valid, it just cannot be an e-invoice.
    expect(
      tryToXRechnung(
        invoice() as never,
        company({ steuernummer: null, ustId: null }) as never,
      ),
    ).toBeUndefined();
  });

  it("returns nothing when the customer has no electronic address", () => {
    expect(
      tryToXRechnung(
        invoice({ customerEmail: null }) as never,
        company() as never,
      ),
    ).toBeUndefined();
  });
});

describe("renderHybridInvoice", () => {
  it("does not swallow a failure that is not a refusal", async () => {
    // A missing PDF is a bug in the caller, not a document that cannot be an
    // e-invoice, so it must surface instead of degrading to a plain PDF.
    await expect(
      renderHybridInvoice({
        document: toXRechnung(invoice() as never, company() as never),
        pdf: undefined as never,
      }),
    ).rejects.toThrow();
  });
});
