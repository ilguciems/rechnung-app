/**
 * Filter vocabulary shared by the invoice list (URL state) and
 * `GET /api/invoices`. A status only means something inside one document
 * lifecycle: an invoice is open, paid or cancelled, a storno is issued and
 * either waits for its refund or is refunded. The list offers only the
 * statuses that belong to the picked document type.
 */

export const INVOICE_TYPE_FILTERS = ["invoice", "storno", "all"] as const;
export type InvoiceTypeFilter = (typeof INVOICE_TYPE_FILTERS)[number];
export const DEFAULT_INVOICE_TYPE_FILTER: InvoiceTypeFilter = "invoice";

export const INVOICE_STATUS_FILTERS = [
  "open",
  "overdue",
  "paid",
  "cancelled",
  "refund-pending",
  "refunded",
] as const;
export type InvoiceStatusFilter = (typeof INVOICE_STATUS_FILTERS)[number];

export const STATUSES_BY_TYPE: Record<
  InvoiceTypeFilter,
  readonly InvoiceStatusFilter[]
> = {
  invoice: ["open", "overdue", "paid", "cancelled"],
  storno: ["refund-pending", "refunded"],
  all: ["open", "overdue", "paid", "cancelled", "refund-pending", "refunded"],
};

export const INVOICE_DISPATCH_FILTERS = ["true", "false"] as const;
export type InvoiceDispatchFilter = (typeof INVOICE_DISPATCH_FILTERS)[number];
