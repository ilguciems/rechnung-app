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

**Gap in this app:** `lib/pdf/pdf.ts` prints `Bezahlt am: …` when `invoice.isPaid && paidAt`. A re-download
after marking paid therefore produces a PDF that differs from the copy the customer holds.

## 2. Cancelling an invoice and refunding money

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

### Retention

- Invoices: 8 years (§14b Abs. 1 UStG, since 2025; §27 Abs. 40 applies the new period to invoices whose
  retention period had not expired on 31.12.2024). Books and bookings: 10 years (AO §147 Abs. 3).
- Corrections are retained like invoices.

## 3. Open work in this app

Backlog, nothing implemented yet:

1. Remove `Bezahlt am` from the customer-facing PDF; keep payment state in the database and the list only,
   or add a separate `Zahlungsbestätigung`.
2. Add a `Rechnungskorrektur` / `Storno` entity: own number series (`STO-YYYY-NNNN`), link to the original
   invoice, corrected or negative amounts, the original invoice becomes `storniert` and is never deleted.
3. Store the actual refund date — it decides the §17 correction period.
4. If e-invoicing is ever added, corrections need document type 381 or 384.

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
