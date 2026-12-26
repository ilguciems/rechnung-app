# Invoicing rules: payment status, corrections and refunds

Domain rules this app has to respect. German law only; every statement below is backed by the
paragraph quoted in brackets and linked at the end.

## 1. Payment status is not part of the invoice

- §14 Abs. 4 UStG lists the mandatory invoice content exhaustively. Payment status and paid date are
  **not** in it: the invoice documents the supply, not its settlement.
- The seller tracks payment in bookkeeping (`Offene-Posten-Liste` / Debitorenkonto); the proof is the
  bank statement (`Buchungsbeleg`, §147 AO). The customer's copy legitimately stays unmarked.
- An issued invoice must stay unaltered — §14 Abs. 3 UStG (`Unversehrtheit des Inhalts`), §146 Abs. 4 AO
  and GoBD Rn. 108/111 (a change must remain traceable and the original content distinguishable).
- If a customer needs proof of payment, the correct document is a `Quittung` (§368 BGB) or a plain
  `Zahlungsbestätigung` — not a re-issued invoice copy stamped "bezahlt". The latter is indistinguishable
  from a second invoice and invites double booking at a business customer.

**Status in this app:** the `Bezahlt am` line is gone, the payment wording is rendered once at the first
dispatch, and the exact PDF bytes are stored in `DocumentArchive` (`lib/document-archive.ts`).
Re-downloads serve those bytes, so the customer's copy can no longer change. Documents sent before
archiving existed were never archived and still render from live data. `getInvoicePaymentNote`
(`lib/payment-note.ts`) derives the wording from `paidAtIssue` and `paymentMethod`, never from the live
`status`, so the HTML preview and the e-invoice keep the issued wording after a later payment too.

## 2. Issuing, paying and cancelling: the operational flow

**The rule:** the customer-facing payment wording is decided once, when the document is issued, and is
frozen at the first dispatch. Everything that happens to the money afterwards — payment arrives,
status changes, invoice is cancelled — is internal bookkeeping and must never change the document the
customer already holds. Two cases exist at issuance:

- **Case A — paid at issuance** (Vorkasse, PayPal, instant payment at checkout). The wording
  _"Betrag bereits dankend erhalten"_ plus the payment method is written into the document before the
  first dispatch; it is sent, archived unaltered and the record starts as `PAID`. The paid remark is part
  of the original, not a stamp applied afterwards. The payment method is chosen from a fixed list in
  `lib/payment-methods.ts` (Vorkasse, Überweisung, Barzahlung, EC-Karte, Kreditkarte, PayPal,
  SEPA-Lastschrift, Sonstiges) and is **mandatory** for this case — `invoiceSchema` rejects an invoice that
  claims the amount was received without naming how. The stored value is the German term, because it
  appears verbatim in the document.
- **Case B — on account** (`Kauf auf Rechnung`). The document is issued with the payment term (for example
  _"Zahlbar innerhalb von 14 Tagen"_), sent, archived unaltered, and the record starts as `OPEN`. That
  term stays in the document even after the money arrives.

**What counts as first dispatch** depends on how the invoice is delivered, and that split stays as it is:

- **Email dispatch enabled** — `organization.mailjet.isEnabled` is true when the invoice is created, so
  `deliveryMethod` is `EMAIL`: the first email send freezes the document.
- **Email dispatch disabled** — `deliveryMethod` is `POST` and sending by email is not an option: the first
  print/download of the PDF is the dispatch that freezes it.
- **Planned for email, but email unusable at dispatch time** — mail dispatch switched off, Mailjet keys
  deleted or no customer address: printing is the only way left to deliver, so the first print freezes it.
  `deliveryMethod` stays `EMAIL` because it records the intent; the channel that was actually used is
  recorded separately.

The split only decides _when_ the document freezes; what the wording says follows the same rules in both
cases. `deliveryMethod` is never rewritten, but the trigger follows what is possible: while email is
unusable an undispatched `EMAIL` invoice falls back to print, and it returns to email if dispatch becomes
possible again before the document went out. Once dispatched, the channel is history and no longer
recomputed. Implementation: [architecture.md](architecture.md) §F "Delivery channel (email vs. print)".

Writing the payment note into the original is not a §14 Abs. 4 UStG requirement — the payment method is
not mandatory content — but it is permitted: §14 Abs. 4 UStG does not forbid additional information as
long as the mandatory items stay complete and legible. What §§14 Abs. 3 UStG, 146 Abs. 4 AO and GoBD
forbid is changing a document **after** issue. So the remark written at issuance is fine; the same remark
appearing later because the status flipped is not. A "received with thanks" note is also not proof of
payment — the bank statement remains the `Buchungsbeleg` (§147 AO).

### Paying an open invoice later

- **The PDF stays untouched.** The copy in the customer's inbox is the reference, so the archive keeps
  exactly the bytes that were sent: no re-render with a "paid" stamp, no overwrite of the file.
- **Only bookkeeping metadata changes:** `status` = `PAID`, `paid_at` = the date the money arrived,
  `payment_method` = for example bank transfer. Since payment status is not invoice content (§1), this is
  the only place the change may surface — the payment term in the document and the `OPEN → PAID`
  transition in the app are two different things.
- **Traceability (GoBD Rn. 108/111):** every status change is written to an audit trail with timestamp and
  user instead of being a silent overwrite, so `open → paid` and any reversal stay reconstructable.
- The date of receipt drives the §17 Abs. 1 S. 8 correction period if the invoice is cancelled later.

### Current behaviour vs. this rule

- Documents are archived on first dispatch: `pdf-invoice` and `send-invoice` generate the PDF, store the
  bytes plus `sha256` in `DocumentArchive`, and stamp `dispatchedAt` / `dispatchChannel` in the same
  request.
- While email is usable, a PDF download is only a preview. Printing a planned email invoice goes through
  the explicit "Per Post versenden (PDF)" action, which freezes the document as `POST` and hands the
  file over in the same request — the dispatch record and the document cannot come apart.
- Rows sent before archiving existed have `dispatchedAt` backfilled from `invoiceSentAt`, but no archive:
  they still render live and are not retroactively frozen.
- `invoiceSentAt` is still written for the existing readers (`getOverduePaymentLevel` in
  `lib/invoice-overdue.ts`, the "sent" badge, `DELETE /api/invoices/last`) and can be dropped once they
  read `dispatchedAt`.

### Cancelling an invoice (`Storno`)

Regardless of whether the invoice is `OPEN` or `PAID`:

- The original PDF and the original record stay; the record moves to `CANCELLED` (`STORNIERT`) and is
  never deleted or overwritten.
- The app issues a **separate new document** (`Stornorechnung`) with its own sequential number, a
  negative amount and an explicit reference to the original invoice number — see section 3 for the
  content, VAT and numbering rules.

## 3. Cancelling an invoice and refunding money

### Terminology

- The UStG never defines "Storno". `Rechnung` is any document settling a supply, whatever it is called
  (§14 Abs. 1 S. 1).
- A correction only has to transmit the missing or incorrect data, in a document that refers specifically
  and unambiguously to the invoice, with the same form and content rules as §14 UStG (§31 Abs. 5 UStDV).
- **`Gutschrift` is not a credit note.** §14 Abs. 2 S. 5 UStG uses the word for an invoice issued by the
  _recipient_ (self-billing), which must carry the literal word "Gutschrift" (§14 Abs. 4 Nr. 10);
  UStAE 14.3 Abs. 2 S. 5 says explicitly that a commercial credit note is not a `Gutschrift`.
  Documents issued by the seller must therefore be called **`Rechnungskorrektur`** or **`Stornorechnung`**.

### Content and numbering

- Reference the original invoice number (UStAE 14.11 Abs. 1 — a new reference number is not required);
  restating the original date is not statutory but is standard practice.
- All §14 Abs. 4 UStG details for the corrected amounts.
- A unique sequential number per document (§14 Abs. 4 Nr. 4). A separate number range for corrections is
  allowed and customary (UStAE 14.5 Abs. 11); gapless runs are not required (UStAE 14.5 Abs. 10).
- Negative amounts are not forbidden. In EN 16931 e-invoices a unit price may not be negative
  (Peppol BR-27) — use a negative quantity or a credit-note document instead.
- Never delete or overwrite the original: GoBD requires correction and storno bookings to stay traceable
  back to the original booking.
- What a correction document looks like in this app — a `CORRECTION` with the corrected details, its own
  `KOR-` number and the original as the payment anchor — is proposed in
  [rechnungskorrektur.md](rechnungskorrektur.md).

### VAT

- Correct the VAT in the period in which the change occurred (§17 Abs. 1 S. 8); supplies that were
  reversed are covered by §17 Abs. 2 Nr. 3.
- Already paid, money refunded: the base is reduced only to the extent the money is actually repaid, in the
  period of repayment (UStAE 17.1 Abs. 2 S. 3). The refund date drives the correction period.
- §14c Abs. 1 UStG keeps the seller liable for VAT shown on an invoice until the correction reaches the
  customer — an internal storno is not enough.
- Kleinunternehmer (§19 UStG) charge no VAT, so there is nothing to correct; the cancellation is still
  documented, and refunds reduce the turnover calculated from received payments.

### Consumer withdrawal

- §355 BGB: 14 days, no reason required. §357 BGB: refund within 14 days, using the same payment method.
- No credit note is required by law — the refund is a payment. A correction document is the bookkeeping
  evidence, and a business customer needs it to reverse input VAT.

### E-invoicing

- If the original had to be an e-invoice (domestic B2B), the correction must be one too, in a suitable
  document type (§31 Abs. 5 S. 3 UStDV; UStAE 14.11 Abs. 1 S. 7).
- The BMF has not fixed the type codes yet; the common choices are **381** (credit note) and **384**
  (corrected invoice).
- Issuing in other formats is allowed until 31.12.2026, until 31.12.2027 for a turnover of at most
  800 000 € (§27 Abs. 38). Receiving has been mandatory since 01.01.2025. B2C and Kleinunternehmer are out
  of scope (§34a S. 3 UStDV).
- How an e-invoice is produced here — engine, data mapping and the phased plan — is in
  [e-invoicing.md](e-invoicing.md).

### Retention

- Invoices: 8 years (§14b Abs. 1 UStG, since 2025; §27 Abs. 40 applies the new period to invoices whose
  retention period had not expired on 31.12.2024). Books and bookings: 10 years (AO §147 Abs. 3).
- Corrections are retained like invoices; reminders count as commercial letters (`Handelsbriefe`) and are
  retained 6 years (§257 Abs. 4 HGB).
- The archive has to stay readable and exportable for the whole period: a yearly ZIP of the archived PDFs
  plus a CSV manifest (number, document type, date, `sha256`) is both the evidence pack for an audit and
  the escape hatch if the app is ever replaced.

## 4. Open work in this app

Remaining backlog. Payment status, the paid-at-issuance path, the document archive and the storno
document are implemented.

1. Show and edit the receipt date in the UI. `PATCH /api/invoices/[id]` accepts `paidAt` and
   `paymentMethod`, but the list toggle still sends only `isPaid`, and un-marking still clears the date
   (the old value survives as an ISO string in `ActivityLog.metadata`).
2. Yearly archive export: `GET /api/archive/export?year=YYYY` (ZIP plus CSV manifest with number,
   document type, date and `sha256`) is specified in [architecture.md](architecture.md) §F but not
   implemented yet.
3. ~~Store the actual refund date — it decides the §17 correction period.~~ Done: `Invoice.refundedAt`
   on a storno (Phase 11 of [e-invoicing.md](e-invoicing.md) §8), bookkeeping only.
4. Drop the legacy `isPaid` and `invoiceSentAt` columns once every reader uses `status` and
   `dispatchedAt`.
5. E-invoicing: engine, mapping and the phased plan are specified in
   [e-invoicing.md](e-invoicing.md). Corrections then need document type 381 or 384.

The audit trail for the "paid" toggle already exists (`logActivity` in `app/api/invoices/[id]/route.ts`
writes an `UPDATE` entry on `INVOICE` via `ActivityLog`); extend it to the storno and to any new status
transition rather than adding a second mechanism.

Questions better answered by a Steuerberater: partial returns with mixed VAT rates, price reductions across
a supply chain (§17 Abs. 1 S. 6).

## Sources

- §14 UStG — https://www.gesetze-im-internet.de/ustg_1980/__14.html
- §14b UStG — https://www.gesetze-im-internet.de/ustg_1980/__14b.html
- §14c UStG — https://www.gesetze-im-internet.de/ustg_1980/__14c.html
- §17 UStG — https://www.gesetze-im-internet.de/ustg_1980/__17.html
- §27 UStG (transitional rules) — https://www.gesetze-im-internet.de/ustg_1980/__27.html
- §31 UStDV — https://www.gesetze-im-internet.de/ustdv_1980/__31.html
- §146 AO — https://www.gesetze-im-internet.de/ao_1977/__146.html
- §147 AO — https://www.gesetze-im-internet.de/ao_1977/__147.html
- §368 BGB — https://www.gesetze-im-internet.de/bgb/__368.html
- §357 BGB — https://www.gesetze-im-internet.de/bgb/__357.html
- BMF FAQ E-Rechnung — https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html
- UStAE (consolidated) — https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Umsatzsteuer/Umsatzsteuer-Anwendungserlass/Umsatzsteuer-Anwendungserlass-aktuell.pdf?__blob=publicationFile&v=1
