# Storno: implementation

The legal rules this design satisfies are in [invoicing-rules.md](invoicing-rules.md) §2–3; this file is
the technical counterpart. Implemented in `app/api/invoices/[id]/storno`, `lib/storno.ts`, the PDF
renderer and `StornoModal.tsx`; the rollout step in §10 (dropping `isPaid`) is tracked in
[invoicing-rules.md](invoicing-rules.md) §4.

## 1. Decisions

| Question      | Decision                                                                           |
| ------------- | ---------------------------------------------------------------------------------- |
| Data model    | Reuse `Invoice` with a `documentType` discriminator                                |
| Numbering     | Own series `STO-YYYY-NNNN`, counter on `Company.lastStornoNumber`                  |
| Payment state | Non-null `status` enum `OPEN` / `PAID` / `ISSUED` / `CANCELLED`; replaces `isPaid` |
| Scope for v1  | Full and partial storno; corrections are documents, never edits                    |

A separate `Storno` table would duplicate the PDF renderer, email sending, list, filters and stats.
UStG treats any document that settles or corrects a supply as a `Rechnung` (§14 Abs. 1 S. 1), so one
table with a discriminator matches the law and keeps one code path.

`status` is non-null and gains a fourth value, `ISSUED`, used only by correction documents. An earlier
draft left it nullable for stornos; the non-null variant wins:

- `NOT NULL` is enforced by the database, whereas "null exactly for stornos" would be an app-level
  invariant that a stray `update` or a later migration can break silently.
- No `InvoiceStatus | null` in the types and no null checks in list, stats and filters.
- `ISSUED` states what the row is: a document that exists and is not payable. `PAID` would be a lie and
  `OPEN` would drop corrections into open items, dunning and receivable totals.
- A correction of an already paid invoice eventually triggers a refund; the enum can grow a `SETTLED`
  value for that step later without reintroducing nullability.

## 2. Model changes

```prisma
enum InvoiceDocumentType {
  INVOICE
  STORNO
}

enum InvoiceStatus {
  /// Invoice issued, payment not received yet.
  OPEN
  /// Invoice settled.
  PAID
  /// Correction document issued; never collected.
  ISSUED
  /// Invoice fully reversed by storno documents.
  CANCELLED
}

model Invoice {
  // …existing fields
  documentType  InvoiceDocumentType @default(INVOICE)
  status        InvoiceStatus       @default(OPEN)
  paymentMethod String?
  cancelledAt   DateTime?

  stornoOfId String?
  stornoOf   Invoice?  @relation("InvoiceStorno", fields: [stornoOfId], references: [id])
  stornos    Invoice[] @relation("InvoiceStorno")

  @@index([companyId, documentType, createdAt(sort: Desc)])
  @@index([stornoOfId])
}

model Company {
  // …existing fields
  lastStornoNumber Int @default(0)
}
```

Rules per row type:

- `INVOICE`: `status` is `OPEN`, `PAID` or `CANCELLED`, `stornoOfId` is null. `CANCELLED` means fully
  stornoed, `cancelledAt` records when. Being stornoed never deletes or rewrites the row.
- `STORNO`: `status = ISSUED`, `paidAt`, `paymentMethod` and `lastReminderLevel` stay empty, `stornoOfId`
  points at the corrected invoice. `documentType` is what the app branches on; `status` is the second
  guard, so "collectible" queries read `status: "OPEN"` and never have to special-case corrections.
- `documentType` and `status` must stay consistent — a `STORNO` never leaves `ISSUED`, an `INVOICE` never
  enters it. Enforce it in the small number of write paths (creation, mark-paid, storno) and cover each
  with a test.
- Storno items copy `description`, `unitCode`, `unitPrice` and `taxRate` unchanged and store a **negative
  `quantity`**. Prices stay positive: EN 16931 forbids a negative unit price (Peppol BR-27), and
  `computeInvoiceTotals` already yields negative totals from a negative quantity. Partial storno is a
  smaller negative quantity, not a smaller price.
- `isPaid` survives one release (dual-write, see §10) and then gets dropped.

## 3. Numbering

- Format `STO-${year}-${counter padded to 4}`, counter from `Company.lastStornoNumber`, incremented in
  the same transaction that creates the document — the pattern already used for `INV` numbers in
  `app/api/invoices/route.ts`.
- A separate range is allowed (UStAE 14.5 Abs. 11) and gapless runs are not required (UStAE 14.5
  Abs. 10). Never reuse or decrement the counter; there is no deletion path for a storno.
- `DELETE /api/invoices/last` (which deletes the last unsent invoice and decrements `lastInvoiceNumber`)
  must filter `documentType: "INVOICE"` and reject `STORNO` rows, otherwise it could delete a correction
  and corrupt the invoice counter. It runs under a row lock on the company and on the invoice, identifies
  the last invoice by the counter suffix (never by `createdAt`, which can disagree after concurrent
  creations), decrements only conditionally on the locked counter value and answers 409 when the client
  clicked a draft that is no longer the last one.
- The existing `@@unique([invoiceNumber, companyId])` still guarantees uniqueness across both series.

## 4. Issuing a storno

`POST /api/invoices/[id]/storno`, body validated with zod:

```json
{
  "items": [{ "itemId": "…", "quantity": 1 }],
  "reason": "optional, max 500 characters"
}
```

Flow, following the conventions of the existing invoice routes:

1. `isAllowedRequestOrigin` → 403, `getAuthData` → 401, scope everything by `session.org.companyId` →
   404 when the invoice is not found.
2. Load the original with `items` and `companySnapshot`.
3. Reject with 400/409 when: `documentType !== "INVOICE"`, `status === "CANCELLED"`, `items` is empty,
   an `itemId` does not belong to the invoice, or a requested quantity exceeds the remaining quantity.
4. Remaining quantity per item = original quantity − sum of quantities already stornoed for that
   `itemId` across existing stornos. Storno lines are grouped by `itemId`, so this is one aggregate
   query over `invoice.stornos`.
5. In one transaction that first takes a `FOR UPDATE` row lock on the original invoice: re-read items and
   existing stornos, re-run the remaining-quantity check on that fresh state, increment `lastStornoNumber`,
   create the storno row with `documentType = "STORNO"`, `status = "ISSUED"`, customer fields,
   `customerId` and `deliveryMethod` copied from the original, and `companySnapshotId` **reused** from
   the original so the correction matches the letterhead the customer received; create the items with
   negated quantities; and — when no remaining quantity is left — set the original to `CANCELLED` with
   `cancelledAt = now`.
6. Audit: `logActivity` `CREATE` on `INVOICE` with
   `{ documentType: "STORNO", stornoNumber, sourceInvoiceNumber, reason }`; a second `UPDATE` entry on
   the original when its status flips.
7. Publish `storno_created` on the Ably org channel so open lists refresh.
8. Respond with `toInvoiceAmounts(storno)` so the UI can open or download it directly.

Concurrency: the unique constraint protects the counter but not the quantities, so the remaining-quantity
check runs inside the transaction under a `FOR UPDATE` row lock on the original invoice: a second storno
of the same invoice re-reads the reversals after the first commits and is rejected when the quantity is no
longer there. The row lock replaces a `Serializable` isolation level, which used to raise spurious 40001
conflicts whenever another request updated the company row (an invoice being created, a setting saved).

## 5. PDF

`lib/pdf/pdf.ts` gains an optional document descriptor so the invoice path renders byte-identically to
today:

- Title `Stornorechnung` instead of `Rechnung Nr. …`.
- Reference line `Stornorechnung zur Rechnung INV-2026-0007 vom 12.03.2026` — the reference is mandatory
  content of a correction (UStAE 14.11 Abs. 1); the original date is customary.
- Negative totals come free from `computeInvoiceTotals`; format them with a leading minus and no
  "Zahlungsziel" or `Bezahlt am` line. A storno is not payable.
- Optional reason text under the reference.
- `toPdfInvoice` / `app/api/invoices/[id]/pdf-invoice/route.ts` pass `documentType`, the original
  number and its date through. The freeze trigger follows the effective channel
  ([invoicing-rules.md](invoicing-rules.md) §2, [architecture.md](architecture.md) §F): print when email
  is planned but unusable, otherwise the first email send. From that dispatch on, the PDF is served from
  `DocumentArchive` (`documentType = STORNO`, see [architecture.md](architecture.md) §F), so a
  re-download returns the exact bytes the customer received.

## 6. Delivery, payment and reminders

- `send-invoice` reuses its current flow; attachment name `storno-<number>.pdf`. Subject and body come
  from the `STORNO` template selected in the send dialog (system template or a custom copy, see
  [architecture.md](architecture.md) §F "Email templates"); `subject` and `html` are required, the route
  no longer derives a default subject from the number.
- `payment-reminder` and `send-reminder` reject `STORNO` (400) — a correction is never dunned.
- `PATCH /api/invoices/[id]` rejects `STORNO` and `CANCELLED`; on `PAID` it stores the receipt date the
  user entered in `paidAt` instead of `new Date()`, and clears it on `OPEN` (see backlog item 2 in
  [invoicing-rules.md](invoicing-rules.md) §4).

## 7. List, filters and stats

- `GET /api/invoices` returns both types; `type` (`invoice` / `storno` / `all`) narrows the document
  type, `status` (`open` / `paid` / `cancelled` / `refund-pending` / `refunded`) the lifecycle state,
  `from` / `to` bound the invoice date as Berlin calendar days (`lib/berlin-date.ts`) and `dispatched`
  splits sent from unsent documents. The list offers only the statuses that belong to the picked type
  (`lib/invoice-filters.ts`): an invoice is filtered by its payment state, a storno by its refund
  state. Default sorting is unchanged, so a storno appears where it was issued.
- The list keeps its filters in the URL through nuqs (`hooks/useInvoicesList.ts`, adapter in
  `app/layout.tsx`), so a reload, a shared link and the Back button restore the same view. The search
  box commits after a 500 ms pause; date presets ("Dieser Monat", …) are resolved to plain `from` /
  `to` days by `lib/invoice-period.ts` before they reach the API.
- Row rendering: badge `Stornorechnung`, negative gross total, link to the original invoice.
- `getInvoiceActions`: no paid toggle and no reminders for stornos; the email action and «Per Post
  versenden» work for a storno like for an invoice (the dialog picks the `STORNO` template by
  `documentType`); `Stornieren` only for invoices whose `status !== "CANCELLED"` and that still have a
  remaining quantity.
- `getOverduePaymentLevel` (`lib/invoice-overdue.ts`) returns `null` unless `status === "OPEN"`, so
  corrections and paid or cancelled documents never look overdue.
- `GET /api/organization/stats`: revenue, the monthly charts (`chartData`, `cashFlow`) and the
  cancellation volume (`cancelledAmount` / `cancelledCount`) cover the selected range and net out
  stornos issued in it (a correction reduces turnover and, for an unpaid original, the receivable).
  `cashFlow` shows billing by issue month against payments grouped by `paidAt` and refunds grouped by
  `refundedAt`, so a storno of a paid invoice shows up as a refund in the month the money went back.
  The response also reports `invoiceCount`, `averageInvoice` and `averagePaymentDays` for the range:
  issued invoices without drafts, stornos and cancelled originals, and the average days from invoice
  date to `paidAt` without invoices paid at issue (`paidAtIssue`). `paymentMethods` groups received
  payments by `paymentMethod` (`null` for later payments without one), and `delivery` counts issued
  invoices by the channel actually used (`dispatchChannel`, falling back to `deliveryMethod`) plus the
  e-invoices among them (`companySnapshot.eInvoiceEnabled`, business customers only). `topCustomers` ranks the five
  customers with the highest net billed revenue in the range (stornos netted per customer, grouped by
  `customerId` or the frozen name when the invoice has no customer link) with their invoice count and
  share. `customerTypes` splits the billed revenue between business and private customers
  (`customerIsBusiness`, absent counts as business), and `customerBase` counts the customers billed in
  the range as new or returning: any issued invoice before the range makes them returning. `vatBreakdown` splits the billed net and VAT by rate with the same `computeInvoiceTotals`
  arithmetic the document prints — the frozen `companySnapshot.isSubjectToVAT` and `taxTreatment`
  decide whether VAT is charged, so §13b and §19 documents get their own buckets and a storno reverses
  the VAT of the original it was issued for. The statistics page shows the cancellation
  volume, so a storno stays visible even though it nets out of revenue. The endpoint is
  restricted to organization admins: a member gets `403`. The receivable cards (`Offene Forderungen`, `Überfällig`, `Erwartet`) and `aging` are a
  snapshot of today, independent of the range: only dispatched open invoices count — the same
  definition as the dashboard, partial stornos netted per invoice — so drafts and corrections of drafts
  stay out.

## 8. UI

- Action on the invoice row opens a modal: item table with remaining quantities pre-filled, quantity
  inputs bounded by the remaining quantity, optional reason, and a warning that the document is issued
  immediately and cannot be edited or deleted afterwards.
- Storno rows look distinct and link back to the corrected invoice.
- German copy in `messages/de.json`, for example `invoices.actions.storno` ("Stornieren"),
  `invoices.storno.title` ("Stornorechnung erstellen"), `.warning`, `.reason`, `.remaining`,
  `invoices.badge.storno` ("Stornorechnung"), plus `apiErrors` keys for the rejection cases of §4.

## 9. Invariants

- The original's content is never updated — only `status` and `cancelledAt` may change, plus delivery
  bookkeeping (`invoiceSentAt`, `lastSentAt`).
- A storno is immutable once created: no edit, no delete, no second storno of the same rows beyond the
  remaining quantity.
- Storno of a storno is rejected.
- Sum of storno quantities per item never exceeds the original quantity; a full cover sets the original
  to `CANCELLED`.
- A storno is born as `ISSUED` and keeps that status; an `INVOICE` never enters `ISSUED`.
- The storno is archived on first dispatch like an invoice: one `DocumentArchive` row with
  `documentType = STORNO`, the exact PDF bytes and their `sha256`.
- Money stays `Decimal` in the database and crosses to `number` only through `toAmount` / `toRate`;
  totals always come from `computeInvoiceTotals`.
- A full storno negates the original's totals exactly: same prices, same rates, only the sign differs.

## 10. Rollout

1. Migration A: enums, `documentType`, non-null `status` defaulting to `OPEN`, `paymentMethod`,
   `cancelledAt`, `stornoOfId`, `lastStornoNumber` and the indexes; backfill `documentType = 'INVOICE'`
   and `status = CASE WHEN "isPaid" THEN 'PAID' ELSE 'OPEN' END` for existing rows.
2. Release 1: write `status` and `isPaid` together, read `status`, ship API, PDF and UI.
3. Release 2: drop `isPaid` after migrating every reader — `grep -rn "isPaid" app lib hooks tests`
   covers the API responses, the list query parameter, stats, the PDF renderer, the MSW handlers and the
   tests.
4. `pnpm start` runs `prisma migrate deploy`, so a merged migration hits production immediately; the
   backfill and the dual-write release have to land in that order (see [AGENTS.md](../AGENTS.md)).

## 11. Tests

- `lib/__tests__/invoice-totals.test.ts`: a full storno negates net, VAT per rate and gross exactly; a
  partial storno keeps every line symmetric.
- `lib/__tests__/storno.test.ts`: number format and counter, remaining-quantity maths, status flip only
  on full cover, `ISSUED` on the storno row, rejection of storno-of-storno and of a `CANCELLED` original.
- `app/api/invoices/[id]/storno/__tests__/route.test.tsx`: 401/403/404/400 branches, the happy path, the
  activity-log entries and the Ably publish.
- `app/api/invoices/__tests__/route.test.tsx`: `type` filter, overdue level `null` for stornos.
- `app/api/organization/stats/__tests__/route.test.tsx`: stornos net out revenue and pending.
- `tests/mocks/handlers.ts`: handler for the new route so hook tests keep working.

## 12. Out of scope

- E-invoice export is specified in [e-invoicing.md](e-invoicing.md): an archived document becomes a hybrid
  PDF/A-3 with the XML attached, and a storno is exported as document type 381 (or 384).
- Tracking the refund payout — the date is done (`Invoice.refundedAt`, Phase 11 of
  [e-invoicing.md](e-invoicing.md) §8), the amount is not tracked yet.
- Corrections that are not a reversal (price reduction, wrong address) — proposed as a `CORRECTION`
  document in [rechnungskorrektur.md](rechnungskorrektur.md), not implemented yet.
- Partial storno with mixed VAT rates — needs the Steuerberater answer listed in
  [invoicing-rules.md](invoicing-rules.md) §4.
