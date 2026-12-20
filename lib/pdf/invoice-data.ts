import { isElectronicAddressScheme } from "@/lib/einvoice/electronic-address";
import { type CompanySnapshotRow, toAmount, toRate } from "@/lib/money";
import type { Company } from "@/lib/zod-schema";
import type { CreatedInvoice, InvoiceRow } from "./pdf";

/** Turns a database invoice into the plain-number shape the PDF renderer uses. */
export const toPdfInvoice = (invoice: InvoiceRow): CreatedInvoice => ({
  ...invoice,
  // The database stores free text; anything outside the scheme list falls back
  // to the email scheme in the mapper instead of reaching the XML.
  customerElectronicAddressScheme: isElectronicAddressScheme(
    invoice.customerElectronicAddressScheme,
  )
    ? invoice.customerElectronicAddressScheme
    : null,
  items: invoice.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitCode: item.unitCode,
    unitPrice: toAmount(item.unitPrice),
    taxRate: toRate(item.taxRate),
  })),
});

export const toPdfCompany = (company: CompanySnapshotRow): Company => ({
  ...company,
  firstTaxRate: toRate(company.firstTaxRate),
  secondTaxRate: toRate(company.secondTaxRate),
});
