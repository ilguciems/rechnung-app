/**
 * Our own semantic model of an EN 16931 invoice.
 *
 * It is deliberately not the shape `@e-invoice-eu/core` expects: that format is
 * a flat Peppol-UBL-ish JSON with attribute keys (`"cbc:TaxAmount@currencyID"`),
 * an implementation detail of one serializer. Keeping the mapper on neutral
 * terms means the engine can be swapped — or a second serializer added — without
 * touching the arithmetic, and it lets the mapper be tested without the engine.
 * The adapter that turns this into the engine's format arrives with Phase 3.
 *
 * Every field names the business term it becomes, so the mapping can be checked
 * against the standard rather than against someone's memory.
 */

/**
 * BT-151 / BT-118: S = standard rate, Z = zero rated, E = exempt (§19) and
 * AE = VAT reverse charge (§13b UStG, the recipient owes the tax).
 */
export type VatCategory = "S" | "Z" | "E" | "AE";

export type Party = {
  /** BT-27 / BT-44 */
  name: string;
  /** BT-35 / BT-50: street and house number together, as EN 16931 wants them. */
  streetName: string;
  /** BT-36 / BT-51: the optional second address line ("Hinterhaus 2"). */
  addressLine2?: string;
  /** BT-37 / BT-52 */
  city: string;
  /** BT-38 / BT-53 */
  postCode: string;
  /** BT-40 / BT-55: ISO 3166-1 alpha-2. */
  countryCode: string;
  /** BT-31 (seller) / BT-48 (buyer): the party's VAT identifier. */
  vatIdentifier?: string;
  /** BT-32, seller only. */
  taxIdentifier?: string;
  /** BT-30, seller only. */
  legalRegistrationId?: string;
  /**
   * BT-29, seller only. EN 16931 wants one of BT-29/30/31 (BR-CO-26, fatal), and
   * a small business run without a commercial-register entry and without a VAT
   * ID has neither - so its tax number identifies the seller here as well.
   */
  sellerIdentifier?: string;
  /**
   * BT-34 / BT-49: the address a receiving system can reach, with its EAS
   * scheme (BT-34-1 / BT-49-1). XRechnung refuses a document without both.
   */
  electronicAddress?: {
    scheme: string;
    value: string;
  };
  /** BG-6, seller only. */
  contact?: {
    name?: string;
    phone?: string;
    email?: string;
  };
};

/** The postal address fields a party and a delivery location share. */
export type PartyAddress = Pick<
  Party,
  "streetName" | "addressLine2" | "city" | "postCode" | "countryCode"
>;

export type EInvoiceLine = {
  /** BT-126 */
  id: string;
  /** BT-153 */
  name: string;
  /** BT-129, always positive — EN 16931 has no negative quantity. */
  quantity: number;
  /** BT-130 */
  unitCode: string;
  /** BT-146, net of VAT, not rounded for display. */
  netUnitPrice: number;
  /** BT-131, rounded to cents. */
  netAmount: number;
  /** BT-151 */
  vatCategory: VatCategory;
  /** BT-152, percent. */
  vatRate: number;
};

export type TaxBreakdown = {
  /** BT-118 */
  vatCategory: VatCategory;
  /** BT-119, percent. */
  vatRate: number;
  /** BT-116 */
  basisAmount: number;
  /** BT-117 */
  taxAmount: number;
  /** BT-120, required when the category is E or AE. */
  exemptionReason?: string;
};

export type EInvoiceTotals = {
  /** BT-106: the sum of the line amounts. */
  lineNetTotal: number;
  /** BT-109: what the lines are worth without VAT. */
  taxExclusiveAmount: number;
  /** BT-110 */
  taxTotalAmount: number;
  /** BT-112 */
  taxInclusiveAmount: number;
  /** BT-113: what the buyer already paid, so BT-115 can be zero. */
  prepaidAmount: number;
  /** BT-115 */
  payableAmount: number;
};

export type EInvoiceDocument = {
  profile: "EN16931";
  /** BT-3: 380 invoice, 381 credit note (our storno). */
  documentTypeCode: "380" | "381";
  /** BT-1 */
  invoiceNumber: string;
  /** BT-2, YYYY-MM-DD */
  issueDate: string;
  /**
   * BT-72, YYYY-MM-DD: when the goods or services were actually delivered. The
   * German CIUS asks for it (BR-DE-TMP-32 flags its absence), and a document
   * without one states the invoice date.
   */
  deliveryDate: string;
  /**
   * BG-15 (BT-75…BT-80): where the supply went, sent on a reverse charge
   * document. XRechnung BR-DE-10/11 wants city (BT-77) and post code (BT-78)
   * whenever the group is present, so the country is never sent alone; on our
   * invoices the place of supply is the buyer's address.
   */
  deliverTo?: PartyAddress;
  /** BT-9, YYYY-MM-DD; absent when the document was paid at issue. */
  dueDate?: string;
  /** BT-5 */
  currency: "EUR";
  /** BT-10, the buyer's own reference. */
  buyerReference: string;
  seller: Party;
  buyer: Party;
  lines: EInvoiceLine[];
  taxBreakdown: TaxBreakdown[];
  totals: EInvoiceTotals;
  /** BG-16 */
  paymentMeans: {
    /** BT-81; 58 is a SEPA credit transfer. */
    typeCode: string;
    /** BT-84 */
    iban?: string;
    /** BT-86 */
    bic?: string;
  };
  /** BT-20 */
  paymentTerms?: string;
  /** BG-3, mandatory on a credit note so the recipient can match it. */
  precedingInvoice?: {
    /** BT-25 */
    number: string;
    /** BT-26 */
    issueDate?: string;
  };
};
