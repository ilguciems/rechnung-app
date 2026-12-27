# Rechnungskorrektur: legal frame and proposal

This file records what a `Rechnungskorrektur` is under German VAT law, where the app stands, and two ways
to end up with a correct invoice: a `CORRECTION` document for one that has already left the house (§ 4),
and editing an invoice in place while it has not been sent yet (§ 5) — which is not a correction in the
legal sense. The draft edit of § 5 is implemented (2026-12-20); the `CORRECTION` document of § 4 is
deferred until a real case needs it — no deadline forces it, so it waits for the first invoice whose
details have to be fixed after it was sent. The legal rules are summarised in
[invoicing-rules.md](invoicing-rules.md) §3, the existing reversal document is described in
[storno.md](storno.md), and the e-invoice path in [e-invoicing.md](e-invoicing.md).

## 1. What the law means by a correction

- There is no statutory word `Rechnungskorrektur`. § 14 Abs. 6 Nr. 5 UStG allows the BMF to permit
  corrections by ordinance; that ordinance is § 31 Abs. 5 UStDV: an invoice can be corrected when it lacks
  details required by § 14 Abs. 4 or § 14a UStG, or when details in it are incorrect. Only the missing or
  wrong details have to be transmitted, in a document that refers specifically and unambiguously to the
  invoice; the correction document itself has to meet the same formal requirements as § 14 UStG.
- UStAE 14.11 fills in the practice:
  - Naming the original invoice number in the document is regularly enough for the reference; a new invoice
    number is not required by law for the correction (Abs. 1 S. 5). A document that is itself a `Rechnung`
    still needs a unique sequential number (§ 14 Abs. 4 Nr. 4 UStG); UStAE 14.5 Abs. 11 allows a separate
    number range for corrections, and gaps are fine (Abs. 10).
  - Correcting missing or wrong details is not a retroactive event (§ 14 Abs. 4 S. 4 UStG; § 175 Abs. 1
    S. 1 Nr. 2, § 233a Abs. 2a AO).
  - Only the issuer can correct (Abs. 2). The customer does not have to return the original (Abs. 1 S. 8)
    and can demand a correction when their input VAT deduction is at risk (Abs. 3).
- A correction that changes the taxable amount follows § 17 UStG: the change lands in the period in which
  it occurred (§ 17 Abs. 1 S. 8) or the reversal period (§ 17 Abs. 2 Nr. 3); a paid invoice is corrected
  only to the extent money is actually repaid (UStAE 17.1 Abs. 2 S. 3). § 14c Abs. 1 UStG keeps the issuer
  bound to a wrongly shown tax until the correction reaches the customer. Both points are already spelled
  out in [invoicing-rules.md](invoicing-rules.md) §3.
- `Gutschrift` is not the seller's word for a correction: § 14 Abs. 2 S. 5 UStG reserves it for an invoice
  issued by the recipient (self-billing), and UStAE 14.3 Abs. 2 S. 5 says a commercial credit note is not a
  `Gutschrift`. Documents the seller issues are `Rechnungskorrektur`, `Stornorechnung` or
  `Korrigierte Rechnung`.

## 2. Two shapes the BMF names

The BMF FAQ on e-invoicing (30.11.2026), question 7b "Berichtigung":

- If the original had to be an e-invoice, a correction under § 31 Abs. 5 UStDV has to be an e-invoice too,
  using the invoice type for a correction. During the transition periods a correction may still be sent as
  a sonstige Rechnung.
- The BMF names three practices: the **ersetzende Berichtigung** (the whole invoice is stated again with
  the corrected data), the **kumulierende Berichtigung** (only the difference is stated) and the
  **kaufmännische Gutschrift** (a bilateral credit note — self-billing, not ours).
- Which invoice type code stands for which practice is not fixed yet. Decisive is that the original plus its
  corrections give the actual invoice data clearly and unambiguously; any workable kind of correction with a
  suitable invoice type may be sent today.

The UNTDID 1001 type codes that matter: `380` commercial invoice, `381` credit note (our storno), `384`
corrected invoice. A corrected invoice belongs behind `384`; the KoSIT fixture has to prove that XRechnung
accepts it, as it already does for the storno's `381`.

## 3. Where the app stands

`STORNO` today is a kumulierende Berichtigung for quantity changes: full or partial reversal by negative
quantity, type `381`, its own `STO-` number, the original becomes `CANCELLED` only when everything is
reversed, and a storno of a storno is rejected ([storno.md](storno.md)).

What is missing:

| Case                                                                                | Shape                     | Today                     |
| ----------------------------------------------------------------------------------- | ------------------------- | ------------------------- |
| goods or services returned, quantity reduced                                        | kumulierende Berichtigung | `STORNO` (381)            |
| wrong or missing customer details, buyer reference, delivery date; amount unchanged | ersetzende Berichtigung   | only storno + new invoice |
| wrong price or tax rate, amount changed                                             | either shape              | only storno + new invoice |
| wrong seller details (company snapshot)                                             | ersetzende Berichtigung   | nothing                   |

`storno.md` §12 and `e-invoicing.md` §11 already mark "corrections that are not a reversal" as out of
scope; this file is that follow-up.

The table is about documents that are already out. For an invoice that has not been sent yet there is a
cheaper variant: edit it in place, no correction document at all (§ 5).

The legal basis for changing nothing but the details is the easiest one: wrong details have no § 17
consequence (§ 14 Abs. 4 S. 4 UStG), so the original stays the operative document for payment and
bookkeeping and only the document handed to the customer changes.

## 4. Proposal: a `CORRECTION` document (deferred)

Deferred on 2026-12-20: nothing requires the feature today, so it is built once a real invoice needs its
details corrected after it has been sent. The decisions that are already settled are in § 6.

A new `documentType = CORRECTION`, the **Rechnungskorrektur**: the whole invoice stated again with the
corrected details, referencing the document it replaces — the ersetzende Berichtigung. Version 1 corrects
only details that leave the amount alone; items and totals stay identical to the original's.

### 4.1 Why unchanged amounts first

- It covers the mistakes that actually happen: a typo in the name, an old or incomplete address, a wrong
  buyer reference (`BT-10`), a wrong delivery date (`BT-72`), a wrong customer email that ended up as
  `BT-49`.
- There is no § 17 consequence: correcting details is not a retroactive event, the tax stays where it is,
  and the original remains the payment anchor with the same amount and due date.
- Amount changes need a decision on the difference and on refunds the app does not have yet (see § 6).

### 4.2 Correctable fields (v1)

The customer snapshot fields — `customerName`, `customerStreet`, `customerHouseNumber`,
`customerAddressSupplement`, `customerZipCode`, `customerCity`, `customerCountry`, `customerEmail`,
`customerPhone` — plus `buyerReference` and `serviceDate`. `customerIsBusiness` is copied, not edited:
whether the customer is a business is a property of the transaction, not a typo.

Copied unchanged: the items (description, quantity, unit code, price, tax rate), `companySnapshotId` (the
seller letterhead is the one the customer already received), `customerId`, `customerNumber`,
`deliveryMethod`, `paidAtIssue`, `paymentMethod`, `customerIsBusiness`. The optional `reason` goes to
`ActivityLog` only, like the storno's.

### 4.3 Model

```prisma
enum InvoiceDocumentType {
  INVOICE
  STORNO
  CORRECTION
}

enum ArchivedDocument {
  INVOICE
  STORNO
  CORRECTION
  REMINDER_1
  REMINDER_2
  REMINDER_3
}

model Invoice {
  // …existing fields
  correctionOfId String?
  correctionOf   Invoice?  @relation("InvoiceCorrection", fields: [correctionOfId], references: [id], onDelete: Restrict)
  corrections    Invoice[] @relation("InvoiceCorrection")

  @@index([correctionOfId])
}

model Company {
  // …existing fields
  lastCorrectionNumber Int @default(0)
}
```

Row rules:

- A `CORRECTION` is born `ISSUED`, like a storno: never payable, never dunned, no receipt date. It borrows
  the frozen data of the document it corrects and copies the items unchanged.
- The document it corrects stays what it was: its `status` and payment bookkeeping are not touched. The
  payment state, reminder clock, open items and stats stay on the original invoice, because the amount owed
  did not change. A "Korrigiert" badge in the list is derived from the `corrections` relation rather than
  from a new status value.
- A correction is itself correctable: a further correction points at the latest correction and replaces it.
  That makes a linear chain, the leaf is the current version, and each correction names the document it
  replaces in `correctionOfId`. At most one successor per document (enforced in the transaction, like the
  storno's remaining quantity). The original remains the accounting anchor regardless of the chain's length.
- Number series `KOR-YYYY-NNNN`, counter `Company.lastCorrectionNumber`, incremented in the same
  transaction that creates the row — the pattern of `INV` and `STO`. A separate range is allowed (UStAE
  14.5 Abs. 11); the unique `[invoiceNumber, companyId]` covers all three series.
- `ArchivedDocument.CORRECTION` keeps the archive honest: one correction, one original, one `sha256`.
- `DELETE /api/invoices/last` keeps filtering `documentType = INVOICE` and must reject a correction as
  well, so the wrong counter is never decremented.

### 4.4 Issuing a correction

`POST /api/invoices/[id]/correction`, body validated with zod: the corrected fields plus an optional
`reason` (max 500 characters).

Flow, following the conventions of the invoice and storno routes:

1. `isAllowedRequestOrigin` → 403, `getAuthData` → 401, scope everything by `session.org.companyId` →
   404.
2. Load the target with `items`, `companySnapshot` and its successor (if any).
3. Reject with 400/409 when the target is a `STORNO`, is `CANCELLED`, has storno rows (v1 keeps amount and
   quantity bookkeeping out of the picture), already has a successor, or when a required field is blank.
4. In one transaction: increment `lastCorrectionNumber`, create the `CORRECTION` row with the corrected
   values and `status = "ISSUED"`, `correctionOfId` pointing at the target, copy the items and the fields of
   §4.2, and set `createdAt` to now — the correction's own issue date.
5. Audit: `logActivity` `CREATE` on `INVOICE` with `{ documentType: "CORRECTION", correctionNumber,
   sourceInvoiceNumber, reason }`.
6. Publish on the Ably org channel so open lists refresh.

The unique counter and the "no successor yet" check need the same serialisation care as the storno's
remaining-quantity check.

### 4.5 PDF

- Title `Rechnungskorrektur Nr. KOR-…`, reference line `Rechnungskorrektur zur Rechnung INV-2026-0007 vom
  12.03.2026` — the same shape as the existing `Stornorechnung zur Rechnung …` line.
- The full corrected invoice content: recipient, items, totals. The totals equal the original's, since v1
  changes no amount.
- Payment: the original's terms, not a fresh 30-day term. `getInvoicePaymentNote` and the due-date
  arithmetic take the original's issue date and payment state, so a correction never restarts the deadline
  the customer already knows.
- Optional reason under the reference line.
- `toPdfInvoice` / `pdf.ts` broaden `documentType` to `INVOICE | STORNO | CORRECTION`; every dispatch path
  already goes through `renderArchivedInvoice`, so the archive and the `BOTH` attachment follow for free.

### 4.6 E-invoice

- If the original was an e-invoice, the correction is one too — automatically, because `companySnapshotId`
  and `customerIsBusiness` are copied and `toXRechnung` refuses neither. A private customer (B2C) or a
  document archived as a plain PDF stays a plain PDF.
- Mapper: `documentTypeCode = "384"` for `CORRECTION`; `BillingReference` (`BG-3`) to the document it
  replaces (number and issue date), as the storno already does for `381`. Lines and totals are the copied
  ones.
- `dueDate` and `paymentTerms` come from the original's issue date, not from the correction's `createdAt`:
  the correction repeats the deadline instead of resetting it. The mapper receives the predecessor's issue
  date for that (the same way it receives `stornoOf`), or an explicit `dueDate` override.
- `types.ts` widens `documentTypeCode` to `"380" | "381" | "384"`.
- Gate: `scripts/render-einvoice-fixtures.ts` gains a corrected invoice; the `xrechnung` job validates CII
  and UBL with the KoSIT validator, `render-pdf-fixtures` adds a hybrid correction for veraPDF and the
  page-total comparison. This is also what confirms `384` is accepted.

### 4.7 List, actions, delivery, stats

- `getInvoiceActions`: add "Rechnung korrigieren" for a leaf that is `INVOICE` or `CORRECTION`, is not
  `CANCELLED`, and has no storno rows; `Stornieren` stays on the invoice; no paid toggle, no reminders for a
  `CORRECTION`.
- Rows: a `CORRECTION` carries the badge `Rechnungskorrektur` and links to the document it replaces; the
  predecessor shows `Korrigiert` and a link to its successor.
- `send-invoice` works unchanged in principle: subject `Rechnungskorrektur KOR-…`, attachment
  `correction-<number>.pdf`. `invoiceAttachments` takes the document kind instead of the current
  `isStorno` boolean so the file name is right for three kinds.
- `payment-reminder`, `send-reminder` and `PATCH /api/invoices/[id]` reject a `CORRECTION` (as they reject a
  `STORNO`); the overdue calculation already returns `null` for anything but `OPEN`.
- `GET /api/organization/stats`: a `CORRECTION` contributes neither revenue nor pending — the original
  still does. Status `ISSUED` already keeps it out of both loops (the period reducer and the open
  receivables query); make it explicit at the top of each so a later status change cannot count the
  same money twice.
- The list's derived `eInvoiceEnabled` needs no special case: the correction carries the same snapshot and
  `customerIsBusiness` as the document it corrects.

### 4.8 UI

- Action on the invoice row opens a modal prefilled from the current version of the document: customer
  fields, buyer reference and delivery date editable; items shown read-only; optional reason; the usual
  warning that the document is issued immediately and can never be changed or deleted.
- German copy in `messages/de.json`, for example `invoices.actions.correct` ("Korrigieren"),
  `invoices.correction.title` ("Rechnungskorrektur erstellen"), `.warning`, `.reason`,
  `invoices.badge.correction` ("Rechnungskorrektur"), `invoices.badge.corrected` ("Korrigiert"), plus
  `apiErrors` keys for the rejection cases of §4.4.

### 4.9 Invariants

- The original document is never updated; a correction is always a new row with its own number.
- A correction carries the same items and the same totals as the document it corrects (v1); a test pins
  the equality.
- The correction chain is linear and has at most one successor per document; a correction of a storno is
  rejected.
- A `CORRECTION` is born `ISSUED` and keeps that status: never collectible, never dunned, never marked
  paid.
- A correction of a document that was not an e-invoice stays a plain PDF; one of an e-invoice becomes a
  hybrid through the same archive path as every other document.
- One correction, one archived original, one `sha256`; `DocumentArchive.documentType = CORRECTION`.
- Money stays `Decimal` in the database and crosses to `number` only through `toAmount` / `toRate`;
  totals always come from `computeInvoiceTotals`.

### 4.10 Rollout

1. Migration: the two enum values (`InvoiceDocumentType`, `ArchivedDocument`), `Invoice.correctionOfId` with
   its index and relation, `Company.lastCorrectionNumber`. Purely additive; existing rows are `INVOICE`.
2. API, PDF, list and UI, covered by the tests of § 7.
3. E-invoice mapping `384`, the KoSIT fixture and the hybrid fixture — the gate that proves the type code.

## 5. Variant: editing an invoice that has not been sent yet

An invoice is only a `Rechnung` once it reaches the customer. The app already acts on that:
`DELETE /api/invoices/last` may delete the newest invoice while it has no archive, no storno and no
`invoiceSentAt` (`app/api/invoices/last/route.ts`), and the list paints an orange dot for `dispatchedAt ===
null`. The lighter sibling of that delete is an **in-place edit** of a draft from the action menu: a
"Bearbeiten" entry opens the invoice form in a modal, prefilled from the row, and saves it with a request
while nothing about the invoice has left the house.

This is not a `Rechnungskorrektur` in the sense of § 31 Abs. 5 UStDV: there is no issued document to
correct, no correction reference and no § 17 event. The one document that is later archived is the
corrected one. The `CORRECTION` document of § 4 stays what answers a **dispatched** invoice.

### 5.1 When editing is allowed

One derived boolean `editable` per row (computed by `GET /api/invoices`, so the action menu and the route
cannot disagree):

- `documentType === "INVOICE"` — a storno or a correction is a document of its own and never editable;
- `dispatchedAt === null` and `invoiceSentAt === null` — no dispatch happened and no legacy send marker is
  set;
- no `DocumentArchive` row for the invoice — no original bytes exist. A first PDF download in the POST
  channel counts as dispatch and archives, so this is a real gate; the preview is the side-effect-free
  `GET /api/invoices/[id]` and stays allowed;
- no stornos and no corrections pointing at the invoice;
- `status === "OPEN"` — paid drafts are discussed in § 5.7;
- a `member` may edit only the invoice they created (same rule as `DELETE /api/invoices/last`); an admin may
  edit any.

Once a document was emailed, printed or archived, editing is closed for good: from there § 4 (details,
same amount) or a storno plus a new invoice (changed amounts) is the path.

### 5.2 Editable fields

The same shape as `POST /api/invoices`, validated by the same zod schema:

- the customer fields, including `customerIsBusiness`, `customerEmail`, `customerPhone`,
  `customerElectronicAddress` (+ scheme) and `sellerIdentifier` (BT-29);
- `buyerReference` and `serviceDate`;
- the items: description, quantity, unit, unit price, tax rate — amounts are recomputed with
  `computeInvoiceTotals`, and a tax rate is dropped for a company that does not charge VAT, as on creation.

Not part of the edit: `invoiceNumber` and `createdAt` stay (the number's `INV-YYYY-NNNN` is tied to the
creation year, editing does not renumber); `companyId`, `companySnapshotId`, `createdByUserId` and
`deliveryMethod` stay as they were (see § 5.7); payment fields (`status`, `paidAtIssue`, `paymentMethod`)
are not touched — only open drafts are editable, so those are empty anyway.

### 5.3 API and transaction

A dedicated `PUT /api/invoices/[id]` (the existing `PATCH /api/invoices/[id]` is the payment toggle; the
body shape differs, so a separate handler keeps both schemas small). Flow, following the route
conventions:

1. `isAllowedRequestOrigin` → 403, `getAuthData` → 401, scope by `session.org.companyId` → 404.
2. Load the invoice with `items`, archive count, storno count and (once § 4 exists) correction count; reject
   with 409 when any condition of § 5.1 fails, with a message naming the reason (sent, archived, corrected,
   paid, …).
3. In one transaction, re-check the draft state with a conditional update on `dispatchedAt: null,
   invoiceSentAt: null` — the dispatch route may run concurrently; if it archived or dispatched first, the
   update finds nothing and the edit answers 409. The archived bytes win.
4. Resolve the customer again with `resolveCustomer` (address, email, phone, `isBusiness`) and update
   `customerId`, `customerNumber` and the customer columns from the payload.
5. Replace the items: `deleteMany` for the draft's `Item` rows, recreate from the payload. Nothing references
   a draft's items — `sourceItemId` exists only on storno lines — so recreating them is safe.
6. Audit: `logActivity` `UPDATE` on `INVOICE` with `diffObjects` old/new, the same shape the company form
   writes, so a draft change stays traceable (GoBD) although the document was never sent; publish on the
   Ably org channel.
7. Return `toInvoiceAmounts(updated)` so the UI can refresh the row.

No migration: only existing columns and rows change. An `Invoice.updatedAt` column would be a separate
decision.

### 5.4 UI

- `getInvoiceActions` adds "Bearbeiten" when `inv.editable` is true. It opens a modal rendering the same
  fields as `InvoiceSection` — customer block, buyer reference, delivery date, items — prefilled from the
  invoice.
- Extract the field set into a shared component so the creation page, the draft modal and the correction
  modal of § 4.8 cannot drift apart; the correction modal keeps its items read-only, the draft modal does
  not.
- On save, invalidate `["invoices"]`; on error keep the modal open with the server message.
- The modal needs no "issued immediately" warning — the hint is that the invoice has not been sent yet and
  the edit closes with the first dispatch.
- German copy in `messages/de.json`: `invoices.actions.edit` ("Bearbeiten"), `invoices.edit.title`
  ("Rechnung bearbeiten"), `.hint`, plus `apiErrors` keys for the 409 cases.

### 5.5 E-invoice

- No special handling: the hybrid is built at the first dispatch from the edited row and its snapshot, so
  the document that gets archived is the corrected one.
- `customerIsBusiness` edited in the draft selects the plain PDF or the e-invoice as always; a company with
  `eInvoiceEnabled` on has nothing in the archive to conflict with, because none exists yet for a draft.
- The e-invoice route reads the archive on first call or renders from the frozen data, both of which only
  exist after dispatch.

### 5.6 Interaction with § 4 and delete-last

- Not dispatched → edit in place (this section); `DELETE /api/invoices/last` stays the heavier option that
  also frees the number.
- Dispatched, details wrong, amount unchanged → `CORRECTION` (§ 4).
- Dispatched, amount wrong → storno plus a new invoice (today), later possibly a difference correction.
- A draft edit never increments or reuses a counter; delete-last still decrements `lastInvoiceNumber`
  because the row disappears.

### 5.7 Decisions (draft edit)

Settled and implemented on 2026-12-20: `PUT /api/invoices/[id]`, the derived `editable` flag on
`GET /api/invoices`, the "Bearbeiten" action and `DraftEditModal` (shared `InvoiceFields` with the
creation page). No migration was needed.

1. **Which marker closes the edit.** All three are checked: `dispatchedAt`, `invoiceSentAt` and the
   archive. They agree in practice because `markDispatched` writes `dispatchedAt` once and refreshes
   `invoiceSentAt` on every send; the archive catches a print/email that was archived before the marker
   landed.
2. **Paid drafts.** Not editable in v1 (`status === "OPEN"` is required). A paid-at-issue draft cannot be
   turned back to `OPEN` (`PATCH` refuses it), so only delete-last + a new invoice changes it. A later
   step can allow an unsent paid draft with a warning.
3. **Delivery method.** `deliveryMethod` is frozen at creation (`EMAIL` vs `POST`, decided from whether
   mail was configured then); editing does not change it. A draft created while mail was off stays `POST`
   even after mail is configured — unchanged from today.
4. **Issue date.** `createdAt` is the invoice date and the number year; an edit keeps both. A draft edited
   days later still carries the old date; moving the date is not part of this variant.
5. **Company snapshot.** The draft stays on the snapshot it was created with. If the company details
   changed in the meantime, the edited draft still prints the old letterhead; re-pointing to the latest
   snapshot on edit would change the seller data as a side effect of a typo fix.
6. **Customer master.** An edit that changes the address can resolve to another `Customer` row and leave
   the previously resolved one behind, possibly without invoices. Left as is in v1 — the same question
   delete-last already has.

## 6. Decisions for the `CORRECTION` document

Settled on 2026-12-20. The `CORRECTION` document itself is deferred until a real case needs it: no
deadline forces it and the app manages today with storno plus a new invoice. Phase 11 of
[e-invoicing.md](e-invoicing.md) §8 — the refund date on a storno — is done; the correction still waits
for a real case.

1. **Amount changes.** Not in v1: a correction only fixes details that leave the amount alone. Amount
   changes wait for a delta model the app does not have yet; until then the path is storno plus a new
   invoice (a kumulierende Berichtigung reusing the storno mechanics is the later option).
2. **Payment anchor.** The original invoice stays the payment and dunning anchor and the correction is a
   document only. `SUPERSEDED` on the original plus the leaf as the active invoice is only needed if
   amount changes arrive later.
3. **Wrong seller details.** v1 reuses the original `CompanySnapshot` on purpose. A wrong company address
   or tax number needs a new snapshot — a separate path later, either built from the current company
   while the e-invoice switch and format stay frozen from the original.
4. **Storno after a correction.** A storno still references the original invoice (the amounts did not
   change), but its customer block is copied from the latest correction instead of the original snapshot,
   so it does not repeat data the correction already fixed.
5. **An explicit type code.** `384` for the corrected invoice, confirmed by the KoSIT fixture (the BMF has
   not fixed the mapping; the fixture turns `384` into a fact the validator accepts).
6. **Corrections of B2C invoices.** A private customer's invoice can be corrected too; no e-invoice is
   produced (the `customerIsBusiness === false` refusal and the snapshot apply as everywhere else).

## 7. Tests

Planned, in the existing files where possible:

- `lib/__tests__/einvoice-mapping.test.ts`: `CORRECTION` maps to `384`, carries the `BillingReference`,
  keeps the original due date and totals; a private customer is refused as before.
- `lib/__tests__/invoice-totals.test.ts` or the correction route test: a correction's totals equal the
  original's line by line and in sum.
- `app/api/invoices/[id]/correction/__tests__/route.test.tsx`: 401/403/404, the rejection cases of § 4.4,
  the happy path (row, number, copied snapshot/items, `status = ISSUED`), the activity log and the Ably
  publish; a second correction of the same document is refused; a correction of a correction is accepted
  and chains.
- `app/api/invoices/[id]/__tests__/route.test.tsx` (draft edit): the happy path (fields, items replaced,
  customer re-resolved, totals), 409 for a sent, archived, stornoed, corrected or paid invoice, 401/403/404,
  the member ownership rule, the `diffObjects` activity entry, and the conditional update losing the race
  against a dispatch.
- `app/api/invoices/__tests__/route.test.tsx`: `editable` is true for an untouched draft and false once
  `dispatchedAt`, an archive or a storno exists.
- `app/api/invoices/[id]/e-invoice/__tests__/route.test.tsx`: the archived correction XML is served; a
  correction with the snapshot switch off answers 409 like any other document.
- `lib/__tests__/einvoice-attachments.test.ts`: a correction's attachment name and the `BOTH` XML.
- `app/components/__tests__/` for the action/modal (edit shown only with `editable`, prefill, save sends the
  PUT) and `tests/mocks/handlers.ts` gets the new route.

## 8. Sources

- UStG § 14, § 14c — https://www.gesetze-im-internet.de/ustg_1980/__14.html
- UStDV § 31 — https://www.gesetze-im-internet.de/ustdv_1980/__31.html
- UStAE 14.11 (Berichtigung von Rechnungen), 14.5 (Nummerierung), 14.3, 17.1 —
  https://www.bundesfinanzministerium.de/Web/DE/Themen/Steuern/Steuerarten/Umsatzsteuer/Umsatzsteuer_Anwendungserlass/umsatzsteuer_anwendungserlass.html
- BMF FAQ E-Rechnung, question 7b "Berichtigung" —
  https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html
- [invoicing-rules.md](invoicing-rules.md) §3 — cancelling, corrections, retention, e-invoicing
- [storno.md](storno.md) — the existing reversal document
