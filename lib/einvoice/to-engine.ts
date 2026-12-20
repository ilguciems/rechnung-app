/**
 * The adapter from our neutral EN 16931 model to the internal format of
 * `@e-invoice-eu/core`.
 *
 * The engine's format is a Peppol-UBL-shaped JSON with attribute keys
 * (`"cbc:TaxAmount"`, `"cbc:InvoicedQuantity@unitCode"`), which is why the
 * semantic model stays separate and this file holds all the syntax knowledge.
 * Two rules keep the adapter honest:
 *
 * - `cbc:CustomizationID` and `cbc:ProfileID` are never set here. The engine
 *   fills them from the requested format, and a hand-written identifier next to
 *   the wrong format produces a document that claims one profile and validates
 *   against another (see docs/e-invoicing.md §4).
 * - Amounts leave as strings. The engine copies them straight into the XML, so
 *   the decimal separator and the rounding are decided once, here.
 */

import type { Invoice } from "@e-invoice-eu/core";
import type {
  EInvoiceDocument,
  Party,
  PartyAddress,
  VatCategory,
} from "./types";

/** XRechnung 3.0, as CII by default — German recipients read either syntax. */
export const XRECHNUNG_FORMATS = {
  xrechnung: "XRECHNUNG-CII",
  "xrechnung-ubl": "XRECHNUNG-UBL",
} as const;

export type XRechnungFormat = keyof typeof XRECHNUNG_FORMATS;

/** BR-DE-19 wants an IBAN behind a SEPA transfer; without one the code is "unset". */
const PAYMENT_MEANS_SEPA = "58";
const PAYMENT_MEANS_UNSPECIFIED = "1";

/**
 * Every amount in the engine's format carries its own currency attribute, even
 * though EN 16931 derives it from BT-5. One currency is all this app issues.
 */
const CURRENCY = "EUR";

type EngineInvoice = Invoice["ubl:Invoice"];
type EngineParty = EngineInvoice["cac:AccountingSupplierParty"]["cac:Party"];
type EngineBuyerParty =
  EngineInvoice["cac:AccountingCustomerParty"]["cac:Party"];
type EngineLine = EngineInvoice["cac:InvoiceLine"][number];
type EngineTaxTotal = EngineInvoice["cac:TaxTotal"][number];
type EngineTaxScheme = NonNullable<EngineParty["cac:PartyTaxScheme"]>[number];

/** Two decimals, dot separator — the engine does not reformat anything. */
const amount = (value: number): string => value.toFixed(2);

/** Rates and quantities: up to four decimals, trailing zeros dropped. */
const decimal = (value: number): string => {
  const trimmed = value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");

  return trimmed === "-0" ? "0" : trimmed;
};

/**
 * BT-146 needs more precision than a cent: the line amount is rounded to cents,
 * and PEPPOL-EN16931-R120 compares it against quantity x price. Four decimals
 * left a cent and a half of drift on a gross-to-net division, six do not.
 */
const unitPrice = (value: number): string => {
  const trimmed = value.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");

  return trimmed === "-0" ? "0" : trimmed;
};

/**
 * The country key is a union of the ISO codes in the engine's types, one union
 * per party; the mapper has already refused anything that is not alpha-2 and the
 * engine validates the value, so the two types are applied at the call site.
 */
const postalAddress = (party: PartyAddress) => ({
  "cbc:StreetName": party.streetName,
  ...(party.addressLine2
    ? { "cbc:AdditionalStreetName": party.addressLine2 }
    : {}),
  "cbc:CityName": party.city,
  "cbc:PostalZone": party.postCode,
  "cac:Country": { "cbc:IdentificationCode": party.countryCode },
});

/** BT-31 rides on the VAT scheme, BT-32 on the tax-authority scheme ("FC"). */
const taxSchemes = (party: Party) => {
  const schemes: EngineTaxScheme[] = [];

  if (party.vatIdentifier) {
    schemes.push({
      "cbc:CompanyID": party.vatIdentifier,
      "cac:TaxScheme": { "cbc:ID": "VAT" },
    });
  }

  if (party.taxIdentifier) {
    schemes.push({
      "cbc:CompanyID": party.taxIdentifier,
      "cac:TaxScheme": { "cbc:ID": "FC" },
    });
  }

  return schemes;
};

/** The schema allows at most two schemes; neither is set only if the mapper let it through. */
const partyTaxScheme = (party: Party): EngineParty["cac:PartyTaxScheme"] => {
  const [first, second] = taxSchemes(party);

  if (!first) return undefined;
  if (!second) return [first];

  return [first, second];
};

const sellerParty = (party: Party) => {
  const schemes = partyTaxScheme(party);

  return {
    ...(party.electronicAddress
      ? {
          "cbc:EndpointID": party.electronicAddress.value,
          "cbc:EndpointID@schemeID": party.electronicAddress
            .scheme as EngineParty["cbc:EndpointID@schemeID"],
        }
      : {}),
    ...(party.sellerIdentifier
      ? { "cac:PartyIdentification": [{ "cbc:ID": party.sellerIdentifier }] }
      : {}),
    "cac:PostalAddress": postalAddress(
      party,
    ) as EngineParty["cac:PostalAddress"],
    ...(schemes ? { "cac:PartyTaxScheme": schemes } : {}),
    "cac:PartyLegalEntity": {
      "cbc:RegistrationName": party.name,
      ...(party.legalRegistrationId
        ? { "cbc:CompanyID": party.legalRegistrationId }
        : {}),
    },
    ...(party.contact
      ? {
          "cac:Contact": {
            ...(party.contact.name ? { "cbc:Name": party.contact.name } : {}),
            ...(party.contact.phone
              ? { "cbc:Telephone": party.contact.phone }
              : {}),
            ...(party.contact.email
              ? { "cbc:ElectronicMail": party.contact.email }
              : {}),
          },
        }
      : {}),
  };
};

const buyerParty = (party: Party) => ({
  ...(party.electronicAddress
    ? {
        "cbc:EndpointID": party.electronicAddress.value,
        "cbc:EndpointID@schemeID": party.electronicAddress
          .scheme as EngineParty["cbc:EndpointID@schemeID"],
      }
    : {}),
  "cac:PostalAddress": postalAddress(
    party,
  ) as EngineBuyerParty["cac:PostalAddress"],
  // BT-48: the buyer's VAT identifier rides on the VAT scheme, as the seller's
  // BT-31 does. Mandatory on a reverse charge document (BR-AE-10, fatal).
  ...(party.vatIdentifier
    ? {
        "cac:PartyTaxScheme": {
          "cbc:CompanyID": party.vatIdentifier,
          "cac:TaxScheme": { "cbc:ID": "VAT" },
        },
      }
    : {}),
  "cac:PartyLegalEntity": { "cbc:RegistrationName": party.name },
});

/**
 * BG-13: BT-72 sits in the delivery group, not at the document root, and a
 * reverse charge document also gives the place of supply (BG-15) as the
 * buyer's address — XRechnung BR-DE-10/11 rejects the group when city (BT-77)
 * or post code (BT-78) is missing.
 */
const delivery = (document: EInvoiceDocument): EngineInvoice["cac:Delivery"] =>
  ({
    "cbc:ActualDeliveryDate": document.deliveryDate,
    ...(document.deliverTo
      ? {
          "cac:DeliveryLocation": {
            "cac:Address": postalAddress(document.deliverTo),
          },
        }
      : {}),
  }) as EngineInvoice["cac:Delivery"];

const taxCategory = (category: VatCategory, rate: number) => ({
  "cbc:ID": category,
  // BR-E-05 and BR-48 want the rate present even for an exempt (§19) document,
  // and it has to be zero there; our model already stores zero for it.
  "cbc:Percent": decimal(rate),
  "cac:TaxScheme": { "cbc:ID": "VAT" },
});

const invoiceLine = (line: EInvoiceDocument["lines"][number]): EngineLine => ({
  "cbc:ID": line.id,
  "cbc:InvoicedQuantity": decimal(line.quantity),
  // The engine types this as the UN/ECE code list; ours is a plain string until
  // the form offers a unit (Phase 6), and the engine validates the value.
  "cbc:InvoicedQuantity@unitCode":
    line.unitCode as EngineLine["cbc:InvoicedQuantity@unitCode"],
  "cbc:LineExtensionAmount": amount(line.netAmount),
  "cbc:LineExtensionAmount@currencyID": CURRENCY,
  "cac:Item": {
    "cbc:Name": line.name,
    "cac:ClassifiedTaxCategory": taxCategory(line.vatCategory, line.vatRate),
  },
  "cac:Price": {
    "cbc:PriceAmount": unitPrice(line.netUnitPrice),
    "cbc:PriceAmount@currencyID": CURRENCY,
  },
});

const taxTotal = (document: EInvoiceDocument): EngineTaxTotal => ({
  "cbc:TaxAmount": amount(document.totals.taxTotalAmount),
  "cbc:TaxAmount@currencyID": CURRENCY,
  "cac:TaxSubtotal": document.taxBreakdown.map((entry) => ({
    "cbc:TaxableAmount": amount(entry.basisAmount),
    "cbc:TaxableAmount@currencyID": CURRENCY,
    "cbc:TaxAmount": amount(entry.taxAmount),
    "cbc:TaxAmount@currencyID": CURRENCY,
    "cac:TaxCategory": {
      ...taxCategory(entry.vatCategory, entry.vatRate),
      ...(entry.exemptionReason
        ? { "cbc:TaxExemptionReason": entry.exemptionReason }
        : {}),
    },
  })),
});

/**
 * Turns the semantic model into the engine's input.
 *
 * Nothing is validated here: `toEInvoice` has already refused what our own data
 * cannot express, and the engine checks its own schema on generate.
 */
export function toEngineInvoice(document: EInvoiceDocument): Invoice {
  const { paymentMeans } = document;
  const iban = paymentMeans.iban;

  const invoice: EngineInvoice = {
    "cbc:ID": document.invoiceNumber,
    "cbc:IssueDate": document.issueDate,
    ...(document.dueDate ? { "cbc:DueDate": document.dueDate } : {}),
    "cac:Delivery": delivery(document),
    "cbc:InvoiceTypeCode": document.documentTypeCode,
    "cbc:DocumentCurrencyCode": document.currency,
    "cbc:BuyerReference": document.buyerReference,
    ...(document.precedingInvoice
      ? {
          "cac:BillingReference": [
            {
              "cac:InvoiceDocumentReference": {
                "cbc:ID": document.precedingInvoice.number,
                ...(document.precedingInvoice.issueDate
                  ? { "cbc:IssueDate": document.precedingInvoice.issueDate }
                  : {}),
              },
            },
          ],
        }
      : {}),
    "cac:AccountingSupplierParty": {
      "cac:Party": sellerParty(document.seller),
    },
    "cac:AccountingCustomerParty": { "cac:Party": buyerParty(document.buyer) },
    "cac:PaymentMeans": [
      {
        "cbc:PaymentMeansCode": iban
          ? PAYMENT_MEANS_SEPA
          : PAYMENT_MEANS_UNSPECIFIED,
        "cbc:PaymentID": document.invoiceNumber,
        ...(iban
          ? {
              "cac:PayeeFinancialAccount": {
                "cbc:ID": iban,
                ...(paymentMeans.bic
                  ? {
                      "cac:FinancialInstitutionBranch": {
                        "cbc:ID": paymentMeans.bic,
                      },
                    }
                  : {}),
              },
            }
          : {}),
      },
    ],
    ...(document.paymentTerms
      ? { "cac:PaymentTerms": { "cbc:Note": document.paymentTerms } }
      : {}),
    "cac:TaxTotal": [taxTotal(document)],
    "cac:LegalMonetaryTotal": {
      "cbc:LineExtensionAmount": amount(document.totals.lineNetTotal),
      "cbc:LineExtensionAmount@currencyID": CURRENCY,
      "cbc:TaxExclusiveAmount": amount(document.totals.taxExclusiveAmount),
      "cbc:TaxExclusiveAmount@currencyID": CURRENCY,
      "cbc:TaxInclusiveAmount": amount(document.totals.taxInclusiveAmount),
      "cbc:TaxInclusiveAmount@currencyID": CURRENCY,
      ...(document.totals.prepaidAmount > 0
        ? {
            "cbc:PrepaidAmount": amount(document.totals.prepaidAmount),
            "cbc:PrepaidAmount@currencyID": CURRENCY,
          }
        : {}),
      "cbc:PayableAmount": amount(document.totals.payableAmount),
      "cbc:PayableAmount@currencyID": CURRENCY,
    },
    "cac:InvoiceLine": document.lines.map(invoiceLine) as [
      EngineLine,
      ...EngineLine[],
    ],
  };

  return { "ubl:Invoice": invoice };
}
