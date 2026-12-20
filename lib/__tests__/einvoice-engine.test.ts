import { toEInvoice } from "../einvoice/to-einvoice";
import { toEngineInvoice } from "../einvoice/to-engine";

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
    { description: "Beratung", quantity: 3, unitPrice: 23.67, taxRate: 19 },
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

const engine = (invoiceOverrides = {}, companyOverrides = {}) =>
  toEngineInvoice(
    toEInvoice({
      profile: "XRechnung",
      invoice: invoice(invoiceOverrides) as never,
      company: company(companyOverrides) as never,
    }),
  )["ubl:Invoice"];

describe("toEngineInvoice", () => {
  it("leaves the profile identifier to the engine", () => {
    // Setting it here produced an XRechnung document inside an EN 16931 PDF
    // during the Phase 1 probe (docs/e-invoicing.md §4).
    const document = engine();

    expect(document["cbc:CustomizationID"]).toBeUndefined();
    expect(document["cbc:ProfileID"]).toBeUndefined();
  });

  it("puts the delivery date in the BG-13 group, not at the root", () => {
    const document = engine({
      serviceDate: new Date("2025-12-28T00:00:00Z"),
    }) as Record<string, unknown>;

    expect(document["cac:Delivery"]).toEqual({
      "cbc:ActualDeliveryDate": "2025-12-28",
    });
    expect(document["cbc:ActualDeliveryDate"]).toBeUndefined();
  });

  it("writes amounts as strings with a currency attribute", () => {
    const document = engine();

    expect(document["cac:LegalMonetaryTotal"]).toMatchObject({
      "cbc:LineExtensionAmount": "59.67",
      "cbc:LineExtensionAmount@currencyID": "EUR",
      "cbc:TaxExclusiveAmount": "59.67",
      "cbc:TaxInclusiveAmount": "71.01",
      "cbc:PayableAmount": "71.01",
    });
    expect(document["cbc:DocumentCurrencyCode"]).toBe("EUR");
  });

  it("keeps enough price precision for the line amount to match", () => {
    // PEPPOL-EN16931-R120 compares quantity x price against the line amount, and
    // a gross-to-net division is not a cent-exact number.
    const [line] = engine()["cac:InvoiceLine"];

    expect(line["cac:Price"]["cbc:PriceAmount"]).toBe("19.890756");
    expect(line["cbc:LineExtensionAmount"]).toBe("59.67");
  });

  it("carries the seller contact, tax schemes and electronic address", () => {
    const party = engine({}, { ustId: "DE123456789" })[
      "cac:AccountingSupplierParty"
    ]["cac:Party"];

    expect(party["cbc:EndpointID"]).toBe("beispiel@example.com");
    expect(party["cbc:EndpointID@schemeID"]).toBe("EM");
    expect(party["cac:PartyTaxScheme"]).toEqual([
      { "cbc:CompanyID": "DE123456789", "cac:TaxScheme": { "cbc:ID": "VAT" } },
      { "cbc:CompanyID": "123/123/123", "cac:TaxScheme": { "cbc:ID": "FC" } },
    ]);
    expect(party["cac:Contact"]).toEqual({
      "cbc:Name": "Buchhaltung",
      "cbc:Telephone": "+49 179 0000000",
      "cbc:ElectronicMail": "beispiel@example.com",
    });
  });

  it("identifies a seller that has neither a register entry nor a VAT ID", () => {
    // BR-CO-26 (fatal) accepts BT-29, BT-30 or BT-31 and does not count the tax
    // number, so a small business has to appear as its own identifier.
    const party = engine({}, { ustId: null, handelsregisternummer: null })[
      "cac:AccountingSupplierParty"
    ]["cac:Party"];

    expect(party["cac:PartyIdentification"]).toEqual([
      { "cbc:ID": "123/123/123" },
    ]);
  });

  it("leaves the seller identifier alone when BT-30 or BT-31 is there", () => {
    const party = engine({}, { ustId: "DE123456789" })[
      "cac:AccountingSupplierParty"
    ]["cac:Party"];

    expect(party["cac:PartyIdentification"]).toBeUndefined();
  });

  it("uses the buyer's supplier number as the seller identifier", () => {
    const party = engine(
      { sellerIdentifier: "SUPPLIER-42" },
      { ustId: "DE123456789" },
    )["cac:AccountingSupplierParty"]["cac:Party"];

    expect(party["cac:PartyIdentification"]).toEqual([
      { "cbc:ID": "SUPPLIER-42" },
    ]);
  });

  it("writes a Leitweg-ID with the 0204 scheme as the buyer's endpoint", () => {
    const party = engine({
      customerElectronicAddress: "04011000-12345-34",
      customerElectronicAddressScheme: "0204",
    })["cac:AccountingCustomerParty"]["cac:Party"];

    expect(party["cbc:EndpointID"]).toBe("04011000-12345-34");
    expect(party["cbc:EndpointID@schemeID"]).toBe("0204");
  });

  it("gives an exempt document a zero rate and the exemption reason", () => {
    const document = engine({}, { isSubjectToVAT: false, ustId: null });
    const [line] = document["cac:InvoiceLine"];
    const [total] = document["cac:TaxTotal"];

    expect(line["cac:Item"]["cac:ClassifiedTaxCategory"]).toMatchObject({
      "cbc:ID": "E",
      "cbc:Percent": "0",
    });
    // BR-E-05 and BR-48: the rate has to be there, and it has to be zero.
    expect(total["cac:TaxSubtotal"]?.[0]["cac:TaxCategory"]).toMatchObject({
      "cbc:ID": "E",
      "cbc:Percent": "0",
      "cbc:TaxExemptionReason":
        "Hinweis: Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
    });
  });

  it("writes category AE, the buyer's VAT ID and the delivery address under reverse charge", () => {
    const document = engine({
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "DE123456789",
    });
    const [line] = document["cac:InvoiceLine"];
    const [total] = document["cac:TaxTotal"];
    const buyer = document["cac:AccountingCustomerParty"]["cac:Party"];

    expect(line["cac:Item"]["cac:ClassifiedTaxCategory"]).toMatchObject({
      "cbc:ID": "AE",
      "cbc:Percent": "0",
    });
    expect(total["cac:TaxSubtotal"]?.[0]["cac:TaxCategory"]).toMatchObject({
      "cbc:ID": "AE",
      "cbc:Percent": "0",
      "cbc:TaxExemptionReason": expect.stringContaining("§ 13b UStG"),
    });
    expect(total["cbc:TaxAmount"]).toBe("0.00");
    // BT-48 is BR-AE-10; the delivery address carries city and post code
    // because XRechnung BR-DE-10/11 rejects BG-15 without them.
    expect(buyer["cac:PartyTaxScheme"]).toEqual({
      "cbc:CompanyID": "DE123456789",
      "cac:TaxScheme": { "cbc:ID": "VAT" },
    });
    expect(document["cac:Delivery"]).toEqual({
      "cbc:ActualDeliveryDate": "2026-01-02",
      "cac:DeliveryLocation": {
        "cac:Address": {
          "cbc:StreetName": "Kundenstraße 7a",
          "cbc:CityName": "Berlin",
          "cbc:PostalZone": "10115",
          "cac:Country": { "cbc:IdentificationCode": "DE" },
        },
      },
    });
  });

  it("transfers a paid-at-issue document without a due date", () => {
    const document = engine({ paidAtIssue: true, paymentMethod: "Vorkasse" });

    expect(document["cbc:DueDate"]).toBeUndefined();
    expect(document["cac:LegalMonetaryTotal"]).toMatchObject({
      "cbc:PrepaidAmount": "71.01",
      "cbc:PayableAmount": "0.00",
    });
    expect(document["cac:PaymentTerms"]).toEqual({
      "cbc:Note": "Betrag bereits dankend erhalten (Vorkasse).",
    });
  });

  it("falls back to an unspecified payment means without an IBAN", () => {
    const means = engine({}, { iban: "" })["cac:PaymentMeans"]?.[0];

    expect(means?.["cbc:PaymentMeansCode"]).toBe("1");
    expect(means?.["cac:PayeeFinancialAccount"]).toBeUndefined();
  });

  it("references the original invoice from a storno", () => {
    const document = engine({
      invoiceNumber: "STO-2026-0001",
      documentType: "STORNO",
      items: [
        {
          description: "Beratung",
          quantity: -3,
          unitPrice: 23.67,
          taxRate: 19,
        },
      ],
      stornoOf: {
        invoiceNumber: "INV-2026-0001",
        createdAt: new Date("2026-01-02T09:00:00Z"),
      },
    });

    expect(document["cbc:InvoiceTypeCode"]).toBe("381");
    expect(document["cac:BillingReference"]).toEqual([
      {
        "cac:InvoiceDocumentReference": {
          "cbc:ID": "INV-2026-0001",
          "cbc:IssueDate": "2026-01-02",
        },
      },
    ]);
    expect(document["cac:InvoiceLine"][0]["cbc:InvoicedQuantity"]).toBe("3");
  });
});
