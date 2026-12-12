import { PAYMENT_TERM_DAYS, SMALL_BUSINESS_NOTE } from "@/lib/document-terms";
import { computeInvoiceTotals, getItemTaxRate } from "@/lib/invoice-totals";
import { roundAmount } from "@/lib/money";
import type {
  EInvoiceDocument,
  EInvoiceLine,
  Party,
  TaxBreakdown,
  VatCategory,
} from "./types";

/** EN 16931 unit code for "Stück"; the form has no unit field yet (Phase 6). */
export const DEFAULT_UNIT_CODE = "C62";

/** BT-81: a SEPA credit transfer, which is what our invoices ask for. */
const SEPA_CREDIT_TRANSFER = "58";

export type EInvoiceItemInput = {
  description: string | null;
  quantity: number;
  unitPrice: number;
  taxRate?: number | null;
  /** BT-130; anything other than a piece has to come from the form (Phase 6). */
  unitCode?: string;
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
  /** BT-10; falls back to the invoice number when empty. */
  buyerReference?: string | null;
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
      | "missingSellerTaxIdentifier"
      | "missingSellerContact"
      | "missingLine"
      | "invalidCountry",
    message: string,
  ) {
    super(message);
    this.name = "EInvoiceError";
  }
}

/** EN 16931 dates are plain ISO dates, and an invoice is dated where it is issued. */
const toIsoDate = (value: Date | string): string => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));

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

  const taxIdentifier = company.ustId?.trim() || company.steuernummer?.trim();

  if (!taxIdentifier) {
    throw new EInvoiceError(
      "missingSellerTaxIdentifier",
      "An e-invoice needs the seller's VAT ID (BT-31) or tax number (BT-32)",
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

  if (invoice.items.length === 0) {
    throw new EInvoiceError(
      "missingLine",
      "An invoice needs at least one line",
    );
  }

  assertCountryCode(company.country, "seller");
  assertCountryCode(invoice.customerCountry, "buyer");

  const items = invoice.items.map((item) => ({
    ...item,
    quantity: item.quantity * sign,
  }));

  const lines: EInvoiceLine[] = items.map((item, index) => {
    const rate = getItemTaxRate(item);
    const netUnitPrice = company.isSubjectToVAT
      ? item.unitPrice / (1 + rate / 100)
      : item.unitPrice;

    return {
      id: String(index + 1),
      name: item.description?.trim() || `Position ${index + 1}`,
      quantity: item.quantity,
      unitCode: item.unitCode ?? DEFAULT_UNIT_CODE,
      netUnitPrice,
      netAmount: roundAmount(item.quantity * netUnitPrice),
      vatCategory: vatCategory(company.isSubjectToVAT, rate),
      // A company that does not charge VAT carries no rate into the document,
      // whatever an old item still holds.
      vatRate: company.isSubjectToVAT ? rate : 0,
    };
  });

  const totals = computeInvoiceTotals(items, {
    isSubjectToVAT: company.isSubjectToVAT,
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
        : {}),
    };

    entry.basisAmount += line.netAmount;
    breakdown.set(key, entry);
  }

  for (const entry of breakdown.values()) {
    entry.basisAmount = roundAmount(entry.basisAmount);
    entry.taxAmount = roundAmount((entry.basisAmount * entry.vatRate) / 100);
  }

  const issueDate = new Date(invoice.createdAt);

  return {
    profile: "EN16931",
    documentTypeCode: isStorno ? "381" : "380",
    invoiceNumber: invoice.invoiceNumber,
    issueDate: toIsoDate(issueDate),
    dueDate: toIsoDate(addDays(issueDate, PAYMENT_TERM_DAYS)),
    currency: "EUR",
    // BT-10. XRechnung insists on it (BR-DE-15) but accepts any text, so a
    // document without a reference of its own falls back to its number rather
    // than failing — the buyer still gets something to quote.
    buyerReference: invoice.buyerReference?.trim() || invoice.invoiceNumber,
    seller: party(company, {
      vatIdentifier: company.ustId?.trim() || undefined,
      taxIdentifier: company.steuernummer?.trim() || undefined,
      legalRegistrationId: company.handelsregisternummer?.trim() || undefined,
      contact: {
        name: company.contactPoint?.trim() || undefined,
        phone: company.phone || undefined,
        email: company.email || undefined,
      },
    }),
    buyer: party({
      name: invoice.customerName,
      street: invoice.customerStreet,
      houseNumber: invoice.customerHouseNumber,
      addressSupplement: invoice.customerAddressSupplement,
      zipCode: invoice.customerZipCode,
      city: invoice.customerCity,
      country: invoice.customerCountry,
    }),
    lines,
    taxBreakdown: [...breakdown.values()],
    totals: {
      lineNetTotal: totals.netTotal,
      taxExclusiveAmount: totals.netTotal,
      taxTotalAmount: totals.vatTotal,
      taxInclusiveAmount: totals.grossTotal,
      payableAmount: totals.grossTotal,
    },
    paymentMeans: {
      typeCode: SEPA_CREDIT_TRANSFER,
      iban: company.iban?.replace(/\s+/g, "") || undefined,
      bic: company.bic || undefined,
    },
    paymentTerms:
      paymentTerms ??
      (isStorno
        ? undefined
        : `Zahlungsziel: ${PAYMENT_TERM_DAYS} Tage ab Rechnungsdatum`),
    precedingInvoice: isStorno
      ? {
          number: invoice.stornoOf?.invoiceNumber ?? "",
          issueDate: invoice.stornoOf?.createdAt
            ? toIsoDate(invoice.stornoOf.createdAt)
            : "",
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
