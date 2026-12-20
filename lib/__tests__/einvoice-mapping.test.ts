import { toEInvoice } from "../einvoice/to-einvoice";

const company = (overrides: Record<string, unknown> = {}) => ({
  name: "Beispielfirma",
  street: "Beispielweg",
  houseNumber: "11",
  addressSupplement: null,
  zipCode: "40670",
  city: "Meerbusch",
  country: "DE",
  phone: "+49 179 0000000",
  email: "beispiel@example.com",
  iban: "DE89 3704 0044 0532 0130 00",
  bic: "INGDDEFFXXX",
  ustId: null,
  steuernummer: "123/123/123",
  handelsregisternummer: null,
  isSubjectToVAT: true,
  ...overrides,
});

const invoice = (overrides: Record<string, unknown> = {}) => ({
  invoiceNumber: "INV-2026-0001",
  createdAt: new Date("2026-01-02T09:00:00Z"),
  documentType: "INVOICE",
  items: [
    { description: "Beratung", quantity: 1, unitPrice: 119, taxRate: 19 },
  ],
  customerName: "Beispielkunde",
  customerStreet: "Kundenstraße",
  customerHouseNumber: "7a",
  customerAddressSupplement: null,
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  customerEmail: "kunde@example.com",
  stornoOf: null,
  ...overrides,
});

const map = (invoiceOverrides = {}, companyOverrides = {}) =>
  toEInvoice({
    invoice: invoice(invoiceOverrides) as never,
    company: company(companyOverrides) as never,
  });

describe("toEInvoice", () => {
  it("maps an invoice with a standard rate", () => {
    const doc = map();

    expect(doc.documentTypeCode).toBe("380");
    expect(doc.profile).toBe("EN16931");
    expect(doc.issueDate).toBe("2026-01-02");
    expect(doc.dueDate).toBe("2026-02-01");
    expect(doc.currency).toBe("EUR");

    expect(doc.lines).toEqual([
      {
        id: "1",
        name: "Beratung",
        quantity: 1,
        unitCode: "C62",
        netUnitPrice: 100,
        netAmount: 100,
        vatCategory: "S",
        vatRate: 19,
      },
    ]);
    expect(doc.taxBreakdown).toEqual([
      {
        vatCategory: "S",
        vatRate: 19,
        basisAmount: 100,
        taxAmount: 19,
      },
    ]);
    expect(doc.totals).toEqual({
      lineNetTotal: 100,
      taxExclusiveAmount: 100,
      taxTotalAmount: 19,
      taxInclusiveAmount: 119,
      prepaidAmount: 0,
      payableAmount: 119,
    });
  });

  it("passes the unit chosen for a line and falls back to pieces", () => {
    const doc = map({
      items: [
        {
          description: "Beratung",
          quantity: 2,
          unitPrice: 119,
          taxRate: 19,
          unitCode: "HUR",
        },
        { description: "Material", quantity: 1, unitPrice: 119, taxRate: 19 },
      ],
    });

    expect(doc.lines.map((line) => line.unitCode)).toEqual(["HUR", "C62"]);
  });

  it("states the date the work was done as the delivery date", () => {
    const doc = map({ serviceDate: new Date("2025-12-28T00:00:00Z") });

    // BT-72, a different day than the invoice date: the December job invoiced in
    // January has to say December.
    expect(doc.deliveryDate).toBe("2025-12-28");
    expect(doc.issueDate).toBe("2026-01-02");
  });

  it("falls back to the invoice date when no delivery date is recorded", () => {
    expect(map().deliveryDate).toBe("2026-01-02");
    expect(map({ serviceDate: null }).deliveryDate).toBe("2026-01-02");
  });

  it("asks for nothing when the document was paid at issue", () => {
    const doc = map({
      paidAtIssue: true,
      paymentMethod: "Vorkasse",
      items: [
        { description: "Beratung", quantity: 1, unitPrice: 119, taxRate: 19 },
      ],
    });

    expect(doc.totals).toMatchObject({
      taxInclusiveAmount: 119,
      prepaidAmount: 119,
      payableAmount: 0,
    });
    expect(doc.dueDate).toBeUndefined();
    expect(doc.paymentTerms).toBe(
      "Betrag bereits dankend erhalten (Vorkasse).",
    );
  });

  it("keeps the payment term of a document that was paid later", () => {
    // The status is bookkeeping: the document was issued with a term and the
    // e-invoice has to say what the archived PDF says (docs/invoicing-rules.md).
    const doc = map({ status: "PAID", paidAtIssue: false });

    expect(doc.dueDate).toBe("2026-02-01");
    expect(doc.paymentTerms).toBe("Zahlungsziel: 30 Tage ab Rechnungsdatum");
    expect(doc.totals.payableAmount).toBe(119);
  });

  it("turns the stored gross price into a net unit price", () => {
    const doc = map({
      items: [
        { description: "Ware", quantity: 3, unitPrice: 23.67, taxRate: 19 },
      ],
    });

    expect(doc.lines[0].netUnitPrice).toBeCloseTo(19.8907563, 6);
    expect(doc.lines[0].netAmount).toBe(59.67);
    expect(doc.totals.taxTotalAmount).toBe(11.34);
    expect(doc.totals.payableAmount).toBe(71.01);
  });

  it("groups the lines per rate and sums the rounded amounts", () => {
    const doc = map({
      items: [
        { description: "A", quantity: 2, unitPrice: 119, taxRate: 19 },
        { description: "B", quantity: 1, unitPrice: 107, taxRate: 7 },
        { description: "C", quantity: 1, unitPrice: 11.9, taxRate: 19 },
      ],
    });

    expect(doc.taxBreakdown).toEqual([
      { vatCategory: "S", vatRate: 19, basisAmount: 210, taxAmount: 39.9 },
      { vatCategory: "S", vatRate: 7, basisAmount: 100, taxAmount: 7 },
    ]);
    expect(doc.totals.taxExclusiveAmount).toBe(310);
    expect(doc.totals.taxTotalAmount).toBe(46.9);
    expect(doc.totals.payableAmount).toBe(356.9);
  });

  it("keeps TaxExclusiveAmount equal to the sum of the lines", () => {
    const doc = map({
      items: Array.from({ length: 7 }, (_, index) => ({
        description: `Position ${index + 1}`,
        quantity: index + 1,
        unitPrice: 3.33 + index,
        taxRate: 19,
      })),
    });

    const sum = doc.lines.reduce((total, line) => total + line.netAmount, 0);

    expect(doc.totals.taxExclusiveAmount).toBeCloseTo(sum, 10);
    expect(doc.totals.payableAmount).toBe(
      doc.totals.taxExclusiveAmount + doc.totals.taxTotalAmount,
    );
  });

  it("exempts a small business and keeps its prices as they are", () => {
    const doc = map(
      {
        items: [
          { description: "Ware", quantity: 2, unitPrice: 20, taxRate: 19 },
        ],
      },
      { isSubjectToVAT: false, ustId: null, steuernummer: "123/123/123" },
    );

    expect(doc.lines[0]).toMatchObject({
      netUnitPrice: 20,
      netAmount: 40,
      vatCategory: "E",
      vatRate: 0,
    });
    expect(doc.taxBreakdown).toEqual([
      {
        vatCategory: "E",
        vatRate: 0,
        basisAmount: 40,
        taxAmount: 0,
        exemptionReason:
          "Hinweis: Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
      },
    ]);
    expect(doc.totals.payableAmount).toBe(40);
  });

  it("marks a zero rate on a taxable company as zero rated, not exempt", () => {
    const doc = map({
      items: [{ description: "Ware", quantity: 1, unitPrice: 50, taxRate: 0 }],
    });

    expect(doc.lines[0].vatCategory).toBe("Z");
    expect(doc.taxBreakdown[0].exemptionReason).toBeUndefined();
    expect(doc.totals.payableAmount).toBe(50);
  });

  it("turns a storno into a credit note with positive amounts", () => {
    const doc = map({
      invoiceNumber: "STO-2026-0001",
      documentType: "STORNO",
      items: [
        { description: "Beratung", quantity: -2, unitPrice: 119, taxRate: 19 },
      ],
      stornoOf: {
        invoiceNumber: "INV-2026-0001",
        createdAt: new Date("2026-01-02T09:00:00Z"),
      },
    });

    expect(doc.documentTypeCode).toBe("381");
    expect(doc.lines[0].quantity).toBe(2);
    expect(doc.lines[0].netAmount).toBe(200);
    expect(doc.totals.payableAmount).toBe(238);
    expect(doc.precedingInvoice).toEqual({
      number: "INV-2026-0001",
      issueDate: "2026-01-02",
    });
  });

  it("keeps a credit note's magnitude equal to the page it reverses", () => {
    // The page prints the reversal with a minus, the XML has to carry positive
    // amounts (BR-27): same document, same number, opposite sign.
    const doc = map({
      invoiceNumber: "STO-2026-0001",
      documentType: "STORNO",
      items: [
        { description: "Beratung", quantity: -2, unitPrice: 119, taxRate: 19 },
      ],
      stornoOf: {
        invoiceNumber: "INV-2026-0001",
        createdAt: new Date("2026-01-02T09:00:00Z"),
      },
    });

    expect(doc.lines[0].quantity).toBe(2);
    expect(doc.totals.payableAmount).toBe(238);
    expect(doc.documentTypeCode).toBe("381");
  });

  it("carries the seller identifiers, contact and bank details", () => {
    const doc = map(
      {},
      { ustId: "DE123456789", handelsregisternummer: "HRB 12345" },
    );

    expect(doc.seller).toEqual({
      name: "Beispielfirma",
      streetName: "Beispielweg 11",
      city: "Meerbusch",
      postCode: "40670",
      countryCode: "DE",
      vatIdentifier: "DE123456789",
      taxIdentifier: "123/123/123",
      legalRegistrationId: "HRB 12345",
      electronicAddress: { scheme: "EM", value: "beispiel@example.com" },
      contact: { phone: "+49 179 0000000", email: "beispiel@example.com" },
    });
    expect(doc.paymentMeans).toEqual({
      typeCode: "58",
      iban: "DE89370400440532013000",
      bic: "INGDDEFFXXX",
    });
    expect(doc.paymentTerms).toBe("Zahlungsziel: 30 Tage ab Rechnungsdatum");
  });

  it("uses the buyer reference when there is one and the invoice number otherwise", () => {
    expect(map().buyerReference).toBe("INV-2026-0001");
    expect(map({ buyerReference: "Leitweg-ID 1234-5678" }).buyerReference).toBe(
      "Leitweg-ID 1234-5678",
    );
  });

  it("passes the contact point on as the seller contact", () => {
    const doc = map({}, { contactPoint: "Buchhaltung" });

    expect(doc.seller.contact).toEqual({
      name: "Buchhaltung",
      phone: "+49 179 0000000",
      email: "beispiel@example.com",
    });
  });

  it("refuses an XRechnung without the seller contact group", () => {
    const asXRechnung = (contactPoint: string | null) =>
      toEInvoice({
        invoice: invoice() as never,
        company: company({ contactPoint }) as never,
        profile: "XRechnung",
      });

    expect(() => asXRechnung(null)).toThrow(/contact person/);
    expect(() => asXRechnung("Buchhaltung")).not.toThrow();
  });

  it("refuses an XRechnung for a customer without an electronic address", () => {
    const asXRechnung = (customerEmail: string | null) =>
      toEInvoice({
        invoice: invoice({ customerEmail }) as never,
        company: company({ contactPoint: "Buchhaltung" }) as never,
        profile: "XRechnung",
      });

    expect(() => asXRechnung(null)).toThrow(/electronic address/);
    // EN 16931 itself does not ask for BT-49.
    expect(() =>
      map({ customerEmail: null, buyerReference: "x" }),
    ).not.toThrow();
  });

  it("refuses a private customer (B2C)", () => {
    expect(() => map({ customerIsBusiness: false })).toThrow(
      /business customers/,
    );
    // Absent means business: rows and fixtures that predate the flag stay B2B.
    expect(() => map()).not.toThrow();
  });

  it("sends a stored electronic address under its own scheme", () => {
    const doc = map({
      customerElectronicAddress: "04011000-12345-34",
      customerElectronicAddressScheme: "0204",
    });

    expect(doc.buyer.electronicAddress).toEqual({
      scheme: "0204",
      value: "04011000-12345-34",
    });
  });

  it("keeps the email under EM when no electronic address is recorded", () => {
    expect(map().buyer.electronicAddress).toEqual({
      scheme: "EM",
      value: "kunde@example.com",
    });
    // A stored address without a scheme still gets one: the email scheme.
    expect(
      map({
        customerEmail: null,
        customerElectronicAddress: "1234567890123",
      }).buyer.electronicAddress,
    ).toEqual({ scheme: "EM", value: "1234567890123" });
  });

  it("accepts a customer without an email when a Leitweg-ID is recorded", () => {
    const doc = toEInvoice({
      invoice: invoice({
        customerEmail: null,
        customerElectronicAddress: "04011000-12345-34",
        customerElectronicAddressScheme: "0204",
      }) as never,
      company: company({ contactPoint: "Buchhaltung" }) as never,
      profile: "XRechnung",
    });

    expect(doc.buyer.electronicAddress).toEqual({
      scheme: "0204",
      value: "04011000-12345-34",
    });
  });

  it("prefers the buyer's supplier number over the tax-number fallback", () => {
    expect(
      map({ sellerIdentifier: "SUPPLIER-42" }).seller.sellerIdentifier,
    ).toBe("SUPPLIER-42");
    // Even with a VAT ID or a register entry present, the number the buyer
    // assigned wins: BT-29 belongs to the document, not to the company.
    expect(
      map(
        { sellerIdentifier: "SUPPLIER-42" },
        { ustId: "DE123456789", handelsregisternummer: "HRB 12345" },
      ).seller.sellerIdentifier,
    ).toBe("SUPPLIER-42");
  });

  it("folds the house number into the street name", () => {
    const doc = map();

    expect(doc.buyer.streetName).toBe("Kundenstraße 7a");
    expect(doc.buyer.countryCode).toBe("DE");
    expect(doc.buyer.addressLine2).toBeUndefined();
  });

  it("keeps the address supplement as the second address line", () => {
    const doc = map({ customerAddressSupplement: "Hinterhaus 2" });

    expect(doc.buyer.streetName).toBe("Kundenstraße 7a");
    expect(doc.buyer.addressLine2).toBe("Hinterhaus 2");
  });

  it("dates an invoice in Berlin, not in UTC", () => {
    // 23:30 UTC on the 31st is the 1st in Berlin.
    const doc = map({ createdAt: new Date("2026-01-31T23:30:00Z") });

    expect(doc.issueDate).toBe("2026-02-01");
    expect(doc.dueDate).toBe("2026-03-03");
  });

  it("refuses a credit note that does not say what it reverses", () => {
    // BR-25 would fail the file; an empty reference would look valid and be
    // useless to the buyer, so the mapper refuses before rendering.
    expect(() =>
      map({
        invoiceNumber: "STO-2026-0001",
        documentType: "STORNO",
        items: [
          {
            description: "Beratung",
            quantity: -1,
            unitPrice: 119,
            taxRate: 19,
          },
        ],
        stornoOf: null,
      }),
    ).toThrow(/it reverses/);
  });

  it("refuses a company without any tax identifier", () => {
    expect(() => map({}, { ustId: null, steuernummer: null })).toThrow(
      /VAT ID/,
    );
  });

  it("refuses a country that is not an ISO code", () => {
    expect(() => map({ customerCountry: "Deutschland" })).toThrow(/ISO 3166-1/);
  });

  it("refuses an invoice without lines", () => {
    expect(() => map({ items: [] })).toThrow(/at least one line/);
  });

  it("maps a reverse charge invoice to category AE without VAT", () => {
    const doc = map({
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "DE123456789",
      items: [
        { description: "Bauleistung", quantity: 8, unitPrice: 65, taxRate: 19 },
      ],
    });

    // §13b UStG: the recipient owes the tax. 65 per hour is the agreed price,
    // not a gross amount — the line stays at 520 and carries category AE.
    expect(doc.lines).toEqual([
      {
        id: "1",
        name: "Bauleistung",
        quantity: 8,
        unitCode: "C62",
        netUnitPrice: 65,
        netAmount: 520,
        vatCategory: "AE",
        vatRate: 0,
      },
    ]);
    expect(doc.taxBreakdown).toEqual([
      {
        vatCategory: "AE",
        vatRate: 0,
        basisAmount: 520,
        taxAmount: 0,
        exemptionReason: expect.stringContaining("§ 13b UStG"),
      },
    ]);
    expect(doc.totals).toEqual({
      lineNetTotal: 520,
      taxExclusiveAmount: 520,
      taxTotalAmount: 0,
      taxInclusiveAmount: 520,
      prepaidAmount: 0,
      payableAmount: 520,
    });
    // BT-48 from BR-AE-10, plus BG-15 with the whole buyer address: XRechnung
    // BR-DE-10/11 rejects the delivery group without city and post code.
    expect(doc.buyer.vatIdentifier).toBe("DE123456789");
    expect(doc.deliverTo).toEqual({
      streetName: "Kundenstraße 7a",
      city: "Berlin",
      postCode: "10115",
      countryCode: "DE",
    });
  });

  it("keeps category AE on the storno of a reverse charge invoice", () => {
    const doc = map({
      invoiceNumber: "STO-2026-0001",
      documentType: "STORNO",
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "DE123456789",
      items: [
        {
          description: "Bauleistung",
          quantity: -8,
          unitPrice: 65,
          taxRate: 19,
        },
      ],
      stornoOf: { invoiceNumber: "INV-2026-0004", createdAt: "2026-01-02" },
    });

    expect(doc.lines[0].vatCategory).toBe("AE");
    expect(doc.lines[0].vatRate).toBe(0);
    expect(doc.buyer.vatIdentifier).toBe("DE123456789");
  });

  it("passes the buyer's VAT identifier on an ordinary invoice too", () => {
    const doc = map({ customerVatId: "DE123456789" });

    expect(doc.buyer.vatIdentifier).toBe("DE123456789");
    // Not a reverse charge document: no BG-15, no AE.
    expect(doc.deliverTo).toBeUndefined();
    expect(doc.lines[0].vatCategory).toBe("S");
  });

  it("refuses a reverse charge invoice without the buyer's VAT identifier", () => {
    expect(() =>
      map({ taxTreatment: "REVERSE_CHARGE", customerVatId: null }),
    ).toThrow(/VAT identifier/);
    expect(() =>
      map({ taxTreatment: "REVERSE_CHARGE", customerVatId: "   " }),
    ).toThrow(/VAT identifier/);
  });

  it("refuses reverse charge for a company that does not charge VAT", () => {
    expect(() =>
      map(
        { taxTreatment: "REVERSE_CHARGE", customerVatId: "DE123456789" },
        { isSubjectToVAT: false },
      ),
    ).toThrow(/charges VAT/);
  });
});
