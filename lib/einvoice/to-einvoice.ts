import {
  PAYMENT_TERM_DAYS,
  REVERSE_CHARGE_NOTE,
  SMALL_BUSINESS_NOTE,
} from "@/lib/document-terms";
import { computeInvoiceTotals, getItemTaxRate } from "@/lib/invoice-totals";
import { roundAmount } from "@/lib/money";
import { getInvoicePaymentNote } from "@/lib/payment-note";
import { documentChargesVat, type TaxTreatment } from "@/lib/tax-treatment";
import { DEFAULT_UNIT_CODE } from "@/lib/units";
import type {
  EInvoiceDocument,
  EInvoiceLine,
  Party,
  TaxBreakdown,
  VatCategory,
} from "./types";

/** BT-81: a SEPA credit transfer, which is what our invoices ask for. */
const SEPA_CREDIT_TRANSFER = "58";

/** BR-DE…: the EAS scheme for a plain email address. */
const EMAIL_SCHEME = "EM";

export type EInvoiceItemInput = {
  description: string | null;
  quantity: number;
  unitPrice: number;
  taxRate?: number | null;
  /** BT-130; a row without one is billed as a piece, as it always was. */
  unitCode?: string | null;
};

/** The frozen document data; structurally what the invoice row and its snapshot hold. */
export type EInvoiceInvoiceInput = {
  invoiceNumber: string;
  createdAt: Date | string;
  documentType?: "INVOICE" | "STORNO";
  items: readonly EInvoiceItemInput[];
  customerName: string;
  customerStreet: string;
  customerHouseNumber: string;
  customerAddressSupplement?: string | null;
  customerZipCode: string;
  customerCity: string;
  customerCountry: string;
  /** BT-49; XRechnung insists on it, so a customer without one cannot receive there. */
  customerEmail?: string | null;
  /**
   * BT-49: the buyer's electronic address and its EAS scheme (Leitweg-ID, GLN,
   * email). Empty falls back to `customerEmail` under the email scheme.
   */
  customerElectronicAddress?: string | null;
  customerElectronicAddressScheme?: string | null;
  /**
   * BT-29: the supplier number this buyer assigned (Lieferantennummer). Empty
   * keeps the seller's own identifier — VAT ID or register number, and the tax
   * number when neither exists.
   */
  sellerIdentifier?: string | null;
  /**
   * BT-48: the buyer's VAT identifier. Mandatory on a reverse charge document
   * (BR-AE-10, fatal), optional otherwise.
   */
  customerVatId?: string | null;
  /**
   * §13b UStG: the recipient owes the VAT. Every line becomes category `AE`
   * with rate 0; absent means the standard treatment.
   */
  taxTreatment?: TaxTreatment | null;
  /**
   * Whether the buyer is a business. Private customers (B2C) are outside the
   * e-invoice mandate; absent means business, as it was before the flag existed.
   */
  customerIsBusiness?: boolean;
  /** BT-10; falls back to the invoice number when empty. */
  buyerReference?: string | null;
  /**
   * The frozen payment state of the document. A document issued as already paid
   * carries the received-note and nothing left to pay; a later status change is
   * bookkeeping and never reaches the document.
   */
  paidAtIssue?: boolean;
  paymentMethod?: string | null;
  /** BT-72; a document without one states the invoice date. */
  serviceDate?: Date | string | null;
  stornoOf?: { invoiceNumber: string; createdAt: Date | string } | null;
};

export type EInvoiceCompanyInput = {
  name: string;
  street: string;
  houseNumber: string;
  addressSupplement?: string | null;
  zipCode: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  /** BT-41; optional in EN 16931, required by XRechnung (BR-DE-5). */
  contactPoint?: string | null;
  iban: string;
  bic: string;
  ustId?: string | null;
  steuernummer?: string | null;
  handelsregisternummer?: string | null;
  isSubjectToVAT: boolean;
};

/**
 * EN 16931 leaves a few things optional that XRechnung makes mandatory. Asking
 * for a profile keeps the lenient mapping lenient and refuses only where the
 * chosen syntax would reject the result anyway.
 */
export type EInvoiceProfile = "EN16931" | "XRechnung";

export type ToEInvoiceInput = {
  invoice: EInvoiceInvoiceInput;
  company: EInvoiceCompanyInput;
  profile?: EInvoiceProfile;
  /** BT-20; defaults to the payment term the page prints. */
  paymentTerms?: string;
};

/**
 * Thrown when the frozen document cannot be expressed as a valid e-invoice.
 * The route turns `code` into a message, so a missing tax identifier reads as
 * "this company cannot issue e-invoices yet" instead of a validator error.
 */
export class EInvoiceError extends Error {
  constructor(
    readonly code:
      | "privateCustomer"
      | "missingSellerTaxIdentifier"
      | "missingSellerContact"
      | "missingBuyerElectronicAddress"
      | "missingBuyerVatId"
      | "reverseChargeNotVatLiable"
      | "missingLine"
      | "missingPrecedingInvoice"
      | "invalidCountry",
    message: string,
  ) {
    super(message);
    this.name = "EInvoiceError";
  }
}

/** Formatters are immutable, and building one per call is measurable.
 * EN 16931 dates are plain ISO dates, and an invoice is dated where it is issued. */
const berlinDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const toIsoDate = (value: Date | string): string => {
  const parts = berlinDate.formatToParts(new Date(value));

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
};

const addDays = (value: Date | string, days: number): Date => {
  const date = new Date(value);
  date.setDate(date.getDate() + days);

  return date;
};

const party = (
  source: {
    name: string;
    street: string;
    houseNumber: string;
    addressSupplement?: string | null;
    zipCode: string;
    city: string;
    country: string;
  },
  extra: Partial<Party> = {},
): Party => ({
  name: source.name.trim(),
  // EN 16931 has one street field and no building number of its own, so the
  // house number is folded in here rather than dropped.
  streetName: `${source.street.trim()} ${source.houseNumber.trim()}`.trim(),
  addressLine2: source.addressSupplement?.trim() || undefined,
  city: source.city.trim(),
  postCode: source.zipCode.trim(),
  countryCode: source.country,
  ...extra,
});

const assertCountryCode = (code: string, role: string) => {
  if (!/^[A-Z]{2}$/.test(code)) {
    throw new EInvoiceError(
      "invalidCountry",
      `The ${role} country must be an ISO 3166-1 alpha-2 code, got "${code}"`,
    );
  }
};

/**
 * Turns the frozen invoice data into the semantic model of an EN 16931 invoice.
 *
 * Pure on purpose: no Prisma, no clock, no I/O — the same invoice always maps to
 * the same document. A storno is a credit note (type 381) with `BillingReference`
 * to the original and **positive** amounts, because EN 16931 forbids a negative
 * quantity (BR-27); our rows store the reversal as negative quantities.
 */
export function toEInvoice({
  invoice,
  company,
  profile = "EN16931",
  paymentTerms,
}: ToEInvoiceInput): EInvoiceDocument {
  const isStorno = invoice.documentType === "STORNO";
  const sign = isStorno ? -1 : 1;
  const paidAtIssue = invoice.paidAtIssue === true;

  // B2C is outside the mandate: a private customer keeps the normal PDF. Only an
  // explicit false counts, so rows and fixtures that predate the flag stay B2B.
  if (invoice.customerIsBusiness === false) {
    throw new EInvoiceError(
      "privateCustomer",
      "An e-invoice is only issued to business customers (B2B)",
    );
  }

  const taxIdentifier = company.ustId?.trim() || company.steuernummer?.trim();

  if (!taxIdentifier) {
    throw new EInvoiceError(
      "missingSellerTaxIdentifier",
      "An e-invoice needs the seller's VAT ID (BT-31) or tax number (BT-32)",
    );
  }

  // §13b UStG: the recipient owes the VAT, so the document shows none and every
  // line carries category AE. BT-48 is then mandatory (BR-AE-10, fatal), and
  // the treatment needs a seller who actually charges VAT.
  const reverseCharge = invoice.taxTreatment === "REVERSE_CHARGE";
  const buyerVatId = invoice.customerVatId?.trim() || undefined;

  if (reverseCharge && !company.isSubjectToVAT) {
    throw new EInvoiceError(
      "reverseChargeNotVatLiable",
      "A reverse charge document needs a company that charges VAT",
    );
  }

  if (reverseCharge && !buyerVatId) {
    throw new EInvoiceError(
      "missingBuyerVatId",
      "A reverse charge invoice needs the buyer's VAT identifier (BT-48)",
    );
  }

  if (profile === "XRechnung") {
    // BR-DE-5/6/7: XRechnung makes the whole BG-6 contact group mandatory,
    // while EN 16931 itself does not ask for it.
    const contactPoint = company.contactPoint?.trim();
    const phone = company.phone?.trim();
    const email = company.email?.trim();

    if (!contactPoint || !phone || !email) {
      throw new EInvoiceError(
        "missingSellerContact",
        "An XRechnung needs the seller's contact person (BT-41), phone (BT-42) and email (BT-43)",
      );
    }
  }

  // BT-49 is the address a receiving system answers to. XRechnung 3.0 keeps the
  // Peppol rule that wants it (PEPPOL-EN16931-R010, fatal). A stored address
  // (Leitweg-ID, GLN, email) wins; without one the customer's email is sent
  // under the email scheme, as it always was.
  const buyerElectronicAddress = invoice.customerElectronicAddress?.trim()
    ? {
        scheme: invoice.customerElectronicAddressScheme || EMAIL_SCHEME,
        value: invoice.customerElectronicAddress.trim(),
      }
    : invoice.customerEmail?.trim()
      ? { scheme: EMAIL_SCHEME, value: invoice.customerEmail.trim() }
      : undefined;

  if (profile === "XRechnung" && !buyerElectronicAddress) {
    throw new EInvoiceError(
      "missingBuyerElectronicAddress",
      "An XRechnung needs the buyer's electronic address (BT-49): an email, a Leitweg-ID or a GLN",
    );
  }

  if (invoice.items.length === 0) {
    throw new EInvoiceError(
      "missingLine",
      "An invoice needs at least one line",
    );
  }

  // BT-25. A credit note is matched against the invoice it reverses, and an
  // empty reference would produce a document that looks valid and is not.
  if (isStorno && !invoice.stornoOf?.invoiceNumber) {
    throw new EInvoiceError(
      "missingPrecedingInvoice",
      "A credit note has to reference the invoice it reverses (BT-25)",
    );
  }

  assertCountryCode(company.country, "seller");
  assertCountryCode(invoice.customerCountry, "buyer");

  const items = invoice.items.map((item) => ({
    ...item,
    quantity: item.quantity * sign,
  }));

  const chargesVat = documentChargesVat(
    company.isSubjectToVAT,
    invoice.taxTreatment,
  );

  const lines: EInvoiceLine[] = items.map((item, index) => {
    const rate = getItemTaxRate(item);
    const netUnitPrice = chargesVat
      ? item.unitPrice / (1 + rate / 100)
      : item.unitPrice;

    return {
      id: String(index + 1),
      name: item.description?.trim() || `Position ${index + 1}`,
      quantity: item.quantity,
      unitCode: item.unitCode ?? DEFAULT_UNIT_CODE,
      netUnitPrice,
      netAmount: roundAmount(item.quantity * netUnitPrice),
      vatCategory: reverseCharge
        ? "AE"
        : vatCategory(company.isSubjectToVAT, rate),
      // A company that does not charge VAT carries no rate into the document,
      // whatever an old item still holds; a reverse charge document neither.
      vatRate: chargesVat ? rate : 0,
    };
  });

  const totals = computeInvoiceTotals(items, {
    isSubjectToVAT: company.isSubjectToVAT,
    taxTreatment: invoice.taxTreatment,
  });

  const breakdown = new Map<string, TaxBreakdown>();

  for (const line of lines) {
    const key = `${line.vatCategory}:${line.vatRate}`;
    const entry = breakdown.get(key) ?? {
      vatCategory: line.vatCategory,
      vatRate: line.vatRate,
      basisAmount: 0,
      taxAmount: 0,
      ...(line.vatCategory === "E"
        ? { exemptionReason: SMALL_BUSINESS_NOTE }
        : line.vatCategory === "AE"
          ? { exemptionReason: REVERSE_CHARGE_NOTE }
          : {}),
    };

    entry.basisAmount += line.netAmount;
    breakdown.set(key, entry);
  }

  for (const entry of breakdown.values()) {
    entry.basisAmount = roundAmount(entry.basisAmount);
    entry.taxAmount = roundAmount((entry.basisAmount * entry.vatRate) / 100);
  }

  const buyerParty = party(
    {
      name: invoice.customerName,
      street: invoice.customerStreet,
      houseNumber: invoice.customerHouseNumber,
      addressSupplement: invoice.customerAddressSupplement,
      zipCode: invoice.customerZipCode,
      city: invoice.customerCity,
      country: invoice.customerCountry,
    },
    buyerVatId ? { vatIdentifier: buyerVatId } : {},
  );

  const issueDate = new Date(invoice.createdAt);

  return {
    profile: "EN16931",
    documentTypeCode: isStorno ? "381" : "380",
    invoiceNumber: invoice.invoiceNumber,
    issueDate: toIsoDate(issueDate),
    // BT-72: the performance date the document records, or the day it was written.
    // A credit note keeps the date of what it reverses, because that is when the
    // performance it takes back happened.
    deliveryDate: invoice.serviceDate
      ? toIsoDate(invoice.serviceDate)
      : toIsoDate(issueDate),
    // BG-15: the place of supply is the buyer's address. XRechnung BR-DE-10/11
    // refuses the group without city and post code, so it goes out in full, not
    // as a bare BT-80.
    deliverTo: reverseCharge
      ? {
          streetName: buyerParty.streetName,
          addressLine2: buyerParty.addressLine2,
          city: buyerParty.city,
          postCode: buyerParty.postCode,
          countryCode: buyerParty.countryCode,
        }
      : undefined,
    // BT-9 belongs to a document that asks for money; one paid at issue asks
    // for nothing, so the term it would state is not the buyer's business.
    dueDate: paidAtIssue
      ? undefined
      : toIsoDate(addDays(issueDate, PAYMENT_TERM_DAYS)),
    currency: "EUR",
    // BT-10. XRechnung insists on it (BR-DE-15) but accepts any text, so a
    // document without a reference of its own falls back to its number rather
    // than failing — the buyer still gets something to quote.
    buyerReference: invoice.buyerReference?.trim() || invoice.invoiceNumber,
    seller: party(company, {
      vatIdentifier: company.ustId?.trim() || undefined,
      taxIdentifier: company.steuernummer?.trim() || undefined,
      legalRegistrationId: company.handelsregisternummer?.trim() || undefined,
      // BT-29 is the supplier number the buyer assigned ("Lieferantennummer"),
      // so it lives on the document, not on the company. Without one, BR-CO-26
      // (fatal) accepts BT-29, BT-30 or BT-31 and does not count the tax
      // number, so a small business with no register entry and no VAT ID falls
      // back to its tax number rather than being unable to issue at all.
      sellerIdentifier:
        invoice.sellerIdentifier?.trim() ||
        (company.handelsregisternummer?.trim() || company.ustId?.trim()
          ? undefined
          : company.steuernummer?.trim() || undefined),
      electronicAddress: company.email?.trim()
        ? { scheme: EMAIL_SCHEME, value: company.email.trim() }
        : undefined,
      contact: {
        name: company.contactPoint?.trim() || undefined,
        phone: company.phone || undefined,
        email: company.email || undefined,
      },
    }),
    buyer: {
      ...buyerParty,
      ...(buyerElectronicAddress
        ? { electronicAddress: buyerElectronicAddress }
        : {}),
    },
    lines,
    taxBreakdown: [...breakdown.values()],
    totals: {
      lineNetTotal: totals.netTotal,
      taxExclusiveAmount: totals.netTotal,
      taxTotalAmount: totals.vatTotal,
      taxInclusiveAmount: totals.grossTotal,
      // BT-113: a document paid at issue has nothing left to pay, and saying so
      // in the totals is what keeps the receiving system from dunning.
      prepaidAmount: paidAtIssue ? totals.grossTotal : 0,
      payableAmount: paidAtIssue ? 0 : totals.grossTotal,
    },
    paymentMeans: {
      typeCode: SEPA_CREDIT_TRANSFER,
      iban: company.iban?.replace(/\s+/g, "") || undefined,
      bic: company.bic || undefined,
    },
    // BT-20 of the document as it was issued: the note never follows a later
    // payment, which is bookkeeping only (see docs/invoicing-rules.md).
    paymentTerms:
      paymentTerms ??
      (isStorno
        ? undefined
        : getInvoicePaymentNote({
            status: paidAtIssue ? "PAID" : "OPEN",
            paidAtIssue,
            paymentMethod: invoice.paymentMethod,
          })),
    precedingInvoice: isStorno
      ? {
          number: invoice.stornoOf?.invoiceNumber ?? "",
          // BT-26 is optional in EN 16931; the original's date is known, so it is
          // always sent, and the guard above has already refused a missing one.
          issueDate: invoice.stornoOf
            ? toIsoDate(invoice.stornoOf.createdAt)
            : undefined,
        }
      : undefined,
  };
}

/**
 * BT-151: a company that does not charge VAT is exempt (E); a taxable company
 * with a zero rate is zero rated (Z), everything else carries the standard rate.
 */
function vatCategory(isSubjectToVAT: boolean, rate: number): VatCategory {
  if (!isSubjectToVAT) return "E";
  if (rate <= 0) return "Z";

  return "S";
}
