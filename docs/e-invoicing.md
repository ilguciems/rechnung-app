# E-invoicing (E-Rechnung): engine, mapping and rollout

Phases 1–11 are implemented (§8). This file records the decisions, the evidence
behind them and the order the work is built in. The legal context — who has to issue and receive
e-invoices when, what counts as content — is in [invoicing-rules.md](invoicing-rules.md) §3
"E-invoicing"; the frozen-document model it fits into is in [architecture.md](architecture.md) §F
"Document archive".

## 1. Scope and legal frame

- An e-invoice in the sense of EN 16931 is **either** an XML document (UBL or CII syntax, in Germany
  XRechnung 3.0) **or** a hybrid PDF that carries that XML as an attachment (ZUGFeRD / Factur-X).
- Germany: receiving is mandatory for domestic B2B since 1 January 2025; issuing becomes mandatory in
  2027 for companies above €800 000 turnover and in 2028 for everyone else. A PDF alone stops being a
  valid invoice then.
- Retention: an e-invoice is retained in the format it was received or sent, for the same 8 years
  (§14b Abs. 1 UStG). The XML is the legally relevant part; the PDF page is the human-readable view.
- For this app the hybrid variant is the natural target: we already render a PDF, and a small business
  sending an e-invoice usually has to hand over something a human can read too.

## 2. Decisions

| Question       | Decision                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------- |
| Engine         | `@e-invoice-eu/core` (CII, UBL, XRechnung 3.0, all Factur-X/ZUGFeRD profiles, PDF/A support) |
| Not            | `pdf-to-einvoice` — it solves PDF **reading**, which we do not need (see §3)                 |
| First format   | XRechnung XML first (no PDF work), hybrid ZUGFeRD second                                     |
| Hybrid profile | `Factur-X-EN16931` (alias `ZUGFeRD-EN16931` / `Comfort`)                                     |
| Archive        | One document, not two: the archived bytes are the hybrid PDF (see §5)                        |
| Storno         | Type code 381 with positive amounts and a `BillingReference` to the original                 |

## 3. Why not `pdf-to-einvoice`

`pdf-to-einvoice` (0.4.0) is a thin wrapper that exists to turn a PDF somebody else produced — from Word,
from another tool — into an e-invoice. Its value is heuristic **text extraction** with `pdfjs-dist`, plus
landing a draft in front of a human. Both are answers to "I have no structured data".

We have the structured data: `Invoice`, `Item`, `CompanySnapshot` and `Customer` in our own database. The
wrapper's own README says so:

> An invoicing program already has what this tool needs: the PDF it renders and the data it renders it
> from. Pass that data on instead of reading it back from the PDF.

Taking the wrapper would add `pdfjs-dist` (36 MB unpacked) and the MCP SDK for a code path we never call,
and would put a one-month-old project between us and the engine. The engine is the interesting part:

|                         | `pdf-to-einvoice`   | `@e-invoice-eu/core`                             |
| ----------------------- | ------------------- | ------------------------------------------------ |
| First npm release       | 11.11.2026 (0.1.0)  | 30.03.2025 (2.0.0)                               |
| Latest                  | 0.4.0               | 3.4.4 (16.11.2026)                               |
| Repository created      | 10.11.2026          | 21.10.2024                                       |
| Stars / forks (GitHub)  | 5 / 0               | 394 / 42                                         |
| Downloads per month     | ~1 980              | ~333 600                                         |
| Licence                 | MIT                 | WTFPL (permissive)                               |
| Unpacked, server-side   | 0.4 MB + 36 MB      | ~20 MB                                           |
| PDF reading, MCP server | yes                 | no                                               |
| Formats                 | Factur-X, XRechnung | CII, UBL, Factur-X (all profiles), XRechnung 3.0 |

Alternatives considered and rejected:

- **`node-zugferd`** (MIT, 224 k/month, 0.1.1-beta) — renders the PDF itself. Our layout, our
  `companySnapshot` and every archived document would be replaced by its template.
- **`factur-x`** (0.0.2, 2 k/month) — too early to depend on.
- **Own CII generator on top of `@cantoo/pdf-lib`** — we would own EN 16931 correctness: code lists,
  business terms, rounding, profile rules. That is the part most likely to be wrong.
- **Java tooling** (Mustang, Konik, KOSIT validator) — production grade, but a JVM in the image. Worth
  using as a **validator in CI**, not as the runtime.

## 4. What was measured

A probe on 10 December 2026, in a throwaway directory — our real archived PDF from the local database
(320 474 bytes) plus data hand-mapped to the engine's internal format, generated as
`Factur-X-EN16931`:

```
output:            331 126 bytes, 1 page
factur-x.xml       attached
/pdfaid:part       3, conformance B
/fx:DocumentFileName  factur-x.xml, /fx:Version 1.0, /fx:ConformanceLevel  EN 16931
/OutputIntents     1
XMP metadata       present
fonts              32, embedded 0   ← not PDF/A-3 compliant
```

Three findings that shape the plan:

1. **The engine works with `pdf-lib` output.** Embedding, XMP and the output intent are handled.
2. **Our PDF is not PDF/A-3** — all 32 fonts are `/Helvetica` `/Type1` standard fonts, which are never
   embedded. `ISO 19005-3` requires every font embedded, so the file would _claim_ PDF/A-3 and fail
   veraPDF. That is a defect in **our** renderer, not in the engine, and it blocks any hybrid approach
   until fixed.
3. **The engine trusts the input.** Passing an XRechnung customization ID while asking for the EN 16931
   profile produced XRechnung XML inside a PDF declaring `EN 16931` — a mismatch a validator rejects. The
   profile ID must be derived from the chosen format, never set by hand at the call site.

**Font probe, after Phase 1a** — our own renderer, checked with `verapdf/cli -f 3b`:

```
fonts        32, embedded 32      ← Liberation Sans; subsets add ≈ 21 KB to a 320 KB document
veraPDF      142 rules pass, 4 fail (70 failed checks)
  6.1.3-1    trailer has no /ID
  6.6.2.1-1  catalog has no XMP metadata stream (no pdfaid)
  6.2.10-2   page has transparency and no OutputIntent
  6.2.4.3-2  67× DeviceRGB without an RGB OutputIntent
```

So the rendering was done and what was left was document metadata — Phase 1b. One more thing the probe
taught us: **pdf-lib 1.17.1's subsetter is broken for some TTFs.** Arimo from Google Fonts renders as
scattered glyphs, with `subset: true` and with `subset: false`, alone and inside the invoice; `@cantoo/pdf-lib`
crashes on it inside `@pdf-lib/fontkit`. Liberation Sans subsets correctly. A font swap is never a pure
configuration change: render a sample and look at it.

**Metadata probe, after Phase 1b** — the same three document kinds, same validator:

```
invoice.pdf  PASS 3b
storno.pdf   PASS 3b
mahnung.pdf  PASS 3b
```

The page content streams are byte-identical to the files rendered before the metadata work, so the archive
gains a conformance claim without the customer seeing a different document.

## 5. Where the e-invoice lives

The hybrid PDF is **different bytes** than the PDF we render today, and our archive is write-once.
Producing a second artifact per invoice would give one invoice two "originals" with two `sha256` values,
which is exactly what the freeze model exists to prevent.

Rule: the archived document **is** the e-invoice. The pipeline becomes
`render → embed XML → archive → serve`, so `document_archive` keeps one row per `(invoiceId,
documentType)` and the `sha256` in the row covers the file the customer received. Consequence: the PDF
renderer must be PDF/A-3 clean _before_ e-invoicing ships, and the preview must show the same bytes that
will be archived.

XRechnung as a standalone XML file is a second serialization of the same data, not a second document: it
needs no archive row, can be generated on demand and is reproducible from the frozen PDF's embedded XML.

## 6. Mapping: what our data does not have yet

This is the real cost of the feature. Each item is a decision, not a bug:

| Gap                   | Today                                                                          | EN 16931 needs                                                  |
| --------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Prices                | stored **VAT included** (`getItemNetTotal` divides, unless the company is §19) | net unit price (BT-146) and net line amount (BT-131), rounded   |
| Quantity unit         | own column `Item.unitCode` (Phase 6), codes in `lib/units.ts`                  | unit code (BT-130), e.g. `C62` (Stück), `HUR` (Stunde), `DAY`   |
| Country               | ISO 3166-1 alpha-2 as of 12.12.2026 (`DE`), displayed through ICU              | the same code, copied into BT-40 / BT-55                        |
| House number          | own field `customerHouseNumber`                                                | folded into `StreetName`; `BuildingNumber` is not in the schema |
| Address supplement    | own field `addressSupplement` ("Hinterhaus 2", "c/o Buchhaltung")              | kept as its own line, `BT-36` / `BT-51`                         |
| Seller tax identifier | `Company.ustId` **or** `Company.steuernummer`, both optional                   | at least one is mandatory (BT-31 / BT-32)                       |
| Contact (XRechnung)   | `Company.contactPoint`, `Company.phone`, `Company.email` (Phase 3a)            | BG-6: contact point, phone, email (BT-41/42/43)                 |
| Buyer reference       | `Invoice.buyerReference`, falling back to the invoice number                   | `BT-10` is mandatory in XRechnung                               |
| Delivery date         | `Invoice.serviceDate` (Phase 8); empty means the invoice date                  | optional (BT-72); `BG-14` only if a period is ever needed       |
| Due date              | implied by the payment note ("30 Tage")                                        | `cbc:DueDate`, derived from issue date + term                   |
| Storno amounts        | stored as **negative quantities**                                              | 381/384 with positive amounts (see §7)                          |

Rounding is defined once, in `computeInvoiceTotals`: every line is rounded to cents and the sums are built
from those rounded amounts, so `TaxExclusiveAmount` equals the sum of the line amounts and `PayableAmount`
equals `TaxInclusiveAmount` — both of which EN 16931 (and the engine) check. Rounding the sum instead of
each line would let a cent appear out of nowhere: ten lines of 1.00 € at 7 % are 9.35 € unrounded but
9.30 € line by line. The PDF, the preview and the e-invoice all read the same function.

Small business (§19 UStG) is a supported case, not an exception: tax category `E`, rate `0`, and the
exemption reason is the wording the page prints, taken from `lib/document-terms.ts` — one constant, so the
XML and the page cannot disagree. A taxable company with a zero rate becomes category `Z` instead.

## 7. Storno

- `documentType = STORNO` maps to type code **381** (credit note); 384 (corrected invoice) stays the
  alternative if a Steuerberater prefers it — see [invoicing-rules.md](invoicing-rules.md) §3.
- Amounts in the XML are **positive**; the mapping negates our stored negative quantities. EN 16931 allows
  neither a negative quantity (BT-129) nor a negative price (BR-27).
- `cac:BillingReference/cac:InvoiceDocumentReference` carries the original number and issue date —
  mandatory for a credit note so the recipient can match it.
- A storno of a storno is already rejected by the API; nothing changes there.

## 8. Phased plan

Each phase ships on its own and leaves the app in a working state. Phase 1 has value even if the rest is
never built: embedded fonts make the archived PDFs render identically everywhere.

### Phase 1a — embedded fonts (done)

- `assets/fonts/` holds Liberation Sans Regular and Bold (SIL OFL 1.1, see `OFL.txt` there);
  `lib/pdf/fonts.ts` registers fontkit and embeds both with `subset: true` for invoices, storno documents
  and reminders.
- Liberation Sans is metric-compatible with Helvetica, so line breaks, column widths and the visual
  result are unchanged; the subsets cost ≈ 21 KB per document.
- **Verified:** 32 of 32 font objects embedded; invoice, storno and reminder render correctly; veraPDF
  reports the font rules as passing.
- Do not swap these files without rendering a sample — pdf-lib's subsetter silently breaks some TTFs
  (§4).

### Phase 1b — PDF/A-3 metadata (done)

The four failing rules were all document metadata rather than rendering. `lib/pdf/pdfa.ts` now closes
them, and every generator calls it before saving — invoice, storno and reminder alike:

- **OutputIntent** pointing at an sRGB ICC profile — fixes `6.2.4.3-2` (67 checks) and `6.2.10-2`
  together, because both were "no RGB destination profile".
- **XMP metadata stream** with `pdfaid:part = 3`, `pdfaid:conformance = B`, `dc:title`/`dc:creator` and
  the `xmp:` dates — fixes `6.6.2.1-1`. The values mirror the info dictionary we set immediately before,
  because PDF/A compares the two.
- **File identifier** `/ID` in the trailer — fixes `6.1.3-1`. Derived from the document title and its
  creation date, so re-rendering the same invoice stays reproducible.
- `scripts/render-pdf-fixtures.ts` renders one document of each kind, and the `pdfa` job in
  [tests.yml](../.github/workflows/tests.yml) runs veraPDF over them. The image is pinned by digest
  (1.30.4) because upstream publishes no versioned tags.

The profile is **generated**, not shipped as a file (`lib/pdf/srgb-profile.ts`): a 2.5 KB ICC v2 matrix
profile with the sRGB primaries, the sRGB tone curve sampled into 1024 entries and the nine tags such a
profile needs. The widely copied `sRGB IEC61966-2.1` file is Hewlett-Packard's, and its redistribution
terms are a question no dependency graph should have to answer. veraPDF accepts the generated one.

- **Verified:** PASS 3b for an invoice, a storno and a reminder; the page content streams are
  byte-identical to the pre-1b renders; the PDF still opens in Chrome and its title bar shows the
  document number from `/Title`.
- Note the realm trap: pdf-lib validates bytes with `instanceof Uint8Array`, so anything from `node:zlib`
  or `TextEncoder` has to be copied into a fresh array before it is handed over.

### Phase 1c — country as ISO code (done)

Country was free text defaulting to `"Deutschland"` in four columns, compared against that literal in six
places, and resolvable to a code only through a 17-entry map of German _and_ English names kept for IBAN
validation. EN 16931 wants `BT-40`/`BT-55` as ISO 3166-1 alpha-2, so the mapper would have had to guess.

- `lib/countries.ts` lists every ISO 3166-1 alpha-2 code plus `XK`; the German label comes from
  `Intl.DisplayNames("de")`, so a country rename arrives with CLDR instead of a code change.
- `CountrySelect` is a searchable combobox — type `öst` or `at` — with Germany pinned on top and the rest
  alphabetical. Typing something that is not a country clears the field, so a half-typed name cannot
  reach a document.
- Storage, defaults and the payload schema all speak codes; `getCountryName` produces the German text in
  the PDF and the preview, so documents look exactly as before.
- The migration converts the four columns and **recomputes `customer.normalizedKey`**, because the
  country is part of the customer identity (§ the AGENTS.md invariant). It ends with a guard that raises
  instead of storing a value that is still not a code.

**Verified:** 250 codes, all nameable by ICU, no duplicate labels; keys recomputed by SQL match
`customerKey()` on live rows; an AT invoice saved through the UI stores `AT` and prints "Österreich";
veraPDF still PASS 3b; 227 tests, lint, typecheck and build green.

### Phase 2 — mapping layer (done)

`lib/einvoice/` holds the mapping, and it stops at a **neutral model** rather than at the engine's JSON:

- `types.ts` describes an EN 16931 invoice, every field annotated with the business term it becomes
  (`BT-146`, `BT-131`, `BG-16` …). The engine's format is a flat Peppol-UBL-ish JSON keyed by attribute
  (`"cbc:TaxAmount@currencyID"`) — a serializer detail. Mapping straight into it would tie the arithmetic
  to one library and make the tests assert someone else's conventions; the adapter that converts this
  model into the engine format belongs to Phase 3 and is a mechanical pass.
- `toEInvoice({ invoice, company })` is pure: no Prisma, no clock, no I/O. It takes the **frozen** data —
  the invoice row carries its own copy of the customer address — so the same invoice always maps to the
  same document.
- Gross → net per line against the `computeInvoiceTotals` rounding, `BT-130` unit code from
  `Item.unitCode` and `C62` (`Stück`) when a historical line carries none, `BT-35`/`BT-50` street with
  the house number folded in, `BT-9` due date as issue date + `PAYMENT_TERM_DAYS`, `BG-16` payment means
  `58` with the company IBAN.
- A storno becomes a credit note (`381`) with **positive** amounts and `BG-3` pointing at the original —
  EN 16931 has no negative quantity, and our rows store the reversal as negative quantities.
- Missing seller tax identifier (`BT-31`/`BT-32`), a non-ISO country or an empty invoice throw an
  `EInvoiceError` with a code, so Phase 3 can answer 409 with a readable message instead of emitting a
  document a validator rejects.

**Verified:** 13 mapper tests — standard rate, gross→net, mixed rates and grouping, the
`TaxExclusiveAmount` = Σ lines invariant, §19 exemption with the page's wording, zero-rated lines, storno
sign flip and `BillingReference`, seller identifiers and payment means, house-number folding, the
Berlin-vs-UTC date and the three refusals. Plus one totals test pinning per-line rounding (ten lines of
1.00 € at 7 % → 9.30 €, not 9.35 €).

The `paymentTerms` of an invoice that was paid at issue — noted as open here — now come from the
document itself: the mapper defaults to `getInvoicePaymentNote` with `paidAtIssue`, the same wording the
page prints, and takes an explicit option only as an override.

### Phase 3a — the fields XRechnung insists on (done)

Verified against the KoSIT Schematron (`itplr-kosit/xrechnung-schematron`,
`ubl/XRechnung-UBL-validation.sch`), which marks these as `fatal`:

| Rule     | Field                                     | Where it lives now               |
| -------- | ----------------------------------------- | -------------------------------- |
| BR-DE-2  | group `SELLER CONTACT` (BG-6)             | company, was already there       |
| BR-DE-5  | `Seller contact point` (BT-41)            | **new** `Company.contactPoint`   |
| BR-DE-6  | `Seller contact telephone number` (BT-42) | `Company.phone`                  |
| BR-DE-7  | `Seller contact email address` (BT-43)    | `Company.email`                  |
| BR-DE-15 | `Buyer reference` (BT-10)                 | **new** `Invoice.buyerReference` |

The split is deliberate: the contact is a company attribute, the buyer reference is the buyer's own
(Leitweg-ID, order number, cost centre) and belongs to the document, so it is frozen with the invoice like
the rest of the buyer's data. An empty reference falls back to the invoice number — valid JSON-free text for
BR-DE-15, and better than refusing to issue the document — while a missing contact point does refuse.

`toEInvoice` now takes a `profile`: EN 16931 stays lenient (BG-6 is optional there), `XRechnung` throws
`missingSellerContact` instead of letting a validator reject the file later.

### Phase 3b — the XML (done)

- `GET /api/invoices/[id]/e-invoice?format=xrechnung|xrechnung-ubl` returns the document, scoped like
  the PDF route. No archive row: the XML is a second serialization of the frozen data (§5).
- `lib/einvoice/to-engine.ts` maps the semantic model to the engine's internal format,
  `lib/einvoice/render.ts` owns the engine call. `cbc:CustomizationID` and `cbc:ProfileID` are **not**
  set — the engine derives both from the requested format (§4, finding 3).
- Every `EInvoiceError` becomes a 409 with German copy from `apiErrors`, so a company that cannot issue
  reads why instead of receiving a document a validator rejects.
- The `xrechnung` CI job renders `scripts/render-einvoice-fixtures.ts` and runs the official KoSIT
  validator (jar and configuration pinned by sha256) over all six fixtures. It is the external check the
  engine cannot provide: its `ValidationService` only compares the JSON with ajv.

Five findings from running the validator, each fixed here:

| Rule                       | What it demands                                                                 |
| -------------------------- | ------------------------------------------------------------------------------- |
| PEPPOL-EN16931-R120        | `PriceAmount` needs more than cents, or quantity × price misses the line amount |
| BR-E-05 / BR-48            | an exempt line **and** breakdown carry the rate — and it has to be 0            |
| PEPPOL-EN16931-R010 / R020 | BT-34 and BT-49, the electronic addresses of both parties, are fatal            |
| BR-CO-26                   | BT-29, BT-30 or BT-31; the tax number (BT-32) alone is not enough               |
| BR-DE-TMP-32               | no delivery date — a hint, not an error; the app has no field for BT-72 yet     |

Consequences for the data model: the buyer's email is now part of the document (`BT-49`), and the tax
number doubles as the seller identifier (`BT-29`) when the company has neither a commercial-register entry
nor a VAT ID — otherwise a §19 business could not issue at all.

### Phase 4 — hybrid ZUGFeRD PDF (done)

Measured before writing any of it, because the risk was the metadata rather than the code: the engine
attaches the XML with its own PDF/A machinery, so the question was whether our rendered document survives
that. It does, and the two gates pass on the same file:

```
hybrid-invoice.pdf   PASS 3b            (veraPDF)
hybrid-invoice.xml   Acceptable         (KoSIT, XRechnung 3.0.2)
```

What the engine does to our file, in case a future version changes it:

- It **replaces** the XMP packet: its own `pdfaid:part 3` / `conformance B`, its own `Producer`, its own
  `dc:title` (`Invoice INV-2026-0001 dated … issued by …`), new `xmp:CreateDate`, and it writes a fresh
  trailer `/ID`. Our `markAsPdfA3` output is therefore the input, not the claim of the hybrid.
- It adds `/MarkInfo`, a structure tree and the Factur-X extension schema, and attaches the XML as
  `xrechnung.xml` (not `factur-x.xml`) with `/AFRelationship /Alternative`; the XMP says
  `fx:Version 3.0`, `fx:ConformanceLevel XRECHNUNG`.
- The page content is untouched: the customer sees the same invoice, 28 KB → 39 KB.

Implementation:

- `lib/einvoice/hybrid.ts`: `tryToXRechnung` (undefined when the document cannot be an e-invoice),
  `renderHybridInvoice` (attaches the XML; a refusal degrades to a plain PDF, a bug throws rather than
  degrading silently) and `extractEInvoiceXml` (walks `/Names → /EmbeddedFiles` and inflates the file
  stream with `node:zlib`, so production keeps the one PDF library the renderer already uses).
- `POST /api/invoices/[id]/pdf-invoice` attaches the XML **before** archiving, so `document_archive` keeps
  one row and one `sha256` per document, and the preview returns exactly the bytes that were archived. The
  same helper (`lib/archived-document.ts`) serves email dispatch and explicit print dispatch, so no channel
  can archive a different original.
- `GET /api/invoices/[id]/e-invoice` serves the XML **out of the archive** when there is one, so the two
  serializations cannot drift; a UBL request is always rendered fresh, because a hybrid file only carries
  CII. The download log records `source: "archive" | "generated"`.
- `scripts/render-pdf-fixtures.ts` renders `hybrid-invoice.pdf` and writes the extracted
  `hybrid-invoice.xml` next to it. CI: the `pdfa` job runs veraPDF over the hybrid, the `xrechnung` job
  validates the extracted XML. Both come from the same file that the app archives.

Consequence worth knowing: the engine stamps `CreateDate`/`ModifyDate` when it builds the file, so the
archived hybrid is not byte-reproducible from the same input. That was already true of the plain PDF only
if the trailer identifier is content-derived; either way the archive is write-once, so the file that was
sent is the file that stays.

### Phase 5 — storno e-invoice (done)

A credit note is type 381 with positive amounts and a `BillingReference` to the original; the page prints
the reversal with a minus. The two representations therefore _can_ disagree, so the fixture script compares
them: it renders `hybrid-storno.pdf`, extracts the XML and fails unless the magnitudes match to the cent
(`page -59.34, xml 59.34`) and the reference still points at `INV-2026-0001`. Both gates run over it —
veraPDF 3b and the KoSIT validator — and the mapping tests cover the type code and the sign flip.

A storno without its original is refused before rendering (`missingPrecedingInvoice`): an empty BT-25 would
produce a file that looks valid and is useless to the buyer.

Two gaps found while verifying this against the running app:

- **Two of the three archiving paths still wrote a plain PDF.** Email dispatch (`send-invoice`) and the
  explicit "Per Post versenden" (`dispatch`) both called `generateInvoicePDF` themselves, so an invoice that
  left by email would have been archived without its XML while the same invoice downloaded as print was
  archived with it — two originals for one document, depending on the channel. All three now go through
  `lib/archived-document.ts`, and route tests assert the hybrid is what gets mailed, archived and returned.
- The download-as-print path only archives when email is unavailable, so the earlier live check had hidden
  the problem: locally email had been switched back on in the settings.

### Phase 6 — UI and settings (done)

- List actions: **done**. "E-Rechnung (XML)" sits next to the PDF action for every document that is not
  cancelled, and the server's German 409 message becomes the toast — "Für eine E-Rechnung fehlt die
  USt-IdNr. bzw. die Steuernummer des Unternehmens" — so the user learns what is missing instead of
  reading a validator error. The download log records the format and whether the XML came from the archive.
- Company settings: **done** for the explanation. The contact person carries the note that it is required
  for an e-invoice together with phone and email, and the tax-number note now says that one of
  "Steuernummer / USt-IdNr" is required. Nothing is enforced in the form: a plain invoice does not need any
  of it, and refusing the whole company form would be the wrong place to insist.
- Invoice form: **done**. Every position carries a unit — Stück (`C62`), Stunde (`HUR`), Tag (`DAY`),
  Pauschal (`LS`) — selected in the form and stored in `Item.unitCode`; `lib/units.ts` is the one list.
  The PDF prints the abbreviation next to the quantity ("2 Std."), the invoice preview prints the same
  string, and the mapper reads the code into `BT-130`. Rows written before the column existed keep
  `null` and print a bare number instead of claiming they were pieces; the XML falls back to `C62`.
  The list is short on purpose: every code in it is a UN/ECE Rec. 20 code a validator knows.
- Picking a description from the invoice form's autocomplete brings the **unit and price of the most recent
  position** with that description (`SELECT DISTINCT ON (description) … ORDER BY description,
  invoice.createdAt DESC`), so a service that is always billed in hours comes back as hours instead of
  resetting to pieces. A unit the list does not know is ignored rather than pushed into the select.
- German copy in `messages/de.json`: `E-Rechnung`, `XRechnung` are in use; `ZUGFeRD` appears only in
  documentation so far, because the app never asks the user to choose a hybrid profile.
- **Done when** a company without the required fields sees why it cannot issue one, not a validator error.

### Phase 7 — rollout (done)

**7a — the switch: done.** `Company.eInvoiceEnabled` decides whether this seller issues e-invoices at all.
It lives on the company, not on the organisation: the tax identifier, contact person and bank details that
an e-invoice is built from are company columns, and an organisation only ever points at one company.

- The value is copied into `CompanySnapshot` when a document is issued, and only that copy is consulted
  afterwards. Turning the switch on therefore changes the next invoice and nothing else: an archived PDF
  is never rewritten, and `GET /api/invoices/[id]/e-invoice` answers 409 (`einvoiceNotEnabled`) for a
  document issued while it was off — except when its archive already holds a hybrid, because then those
  are the bytes the customer has. The list hides "E-Rechnung (XML)" for such rows instead of offering a
  download that would fail.
- Turning it on requires what `toXRechnung` refuses without — `lib/einvoice/readiness.ts` is the one list:
  a tax identifier (`BT-31`/`BT-32`) and the XRechnung contact group (`BT-41`/`42`/`43`, where the phone
  and email already come from the company form). The checkbox stays locked and names what is missing; the
  same check runs in `PATCH /api/company` against the merged result, so a request cannot enable a switch
  the form would have refused, and a save that would leave it on without those fields is refused too.
  The buyer half (`BT-49`) depends on the customer, so it stays a per-invoice fallback to a plain PDF.
- The switch carries a note that the mandate applies only between domestic businesses, so private
  customers (B2C) and Kleinunternehmer under §19 UStG see that turning it on is voluntary.
- Only a business customer (B2B) gets an e-invoice: `Invoice.customerIsBusiness` is frozen with the
  document (default `true`), and `toEInvoice` refuses a private one with `privateCustomer` — the invoice
  is then archived as a plain PDF like any other that cannot be an e-invoice, and the list hides the XML
  action. `Company.defaultCustomerIsBusiness` (the "Kundenkreis" select in the e-invoice block) pre-checks
  the checkbox in the invoice form; it is a form default and stays out of `CompanySnapshot`.
  `Customer.isBusiness` follows the last classification an invoice form sent. A storno copies the flag
  from the document it reverses.
- **Measured** on the local instance: switch off → new invoice listed with `eInvoiceEnabled: false`, the
  XML action absent, `GET …/e-invoice` 409 "Diese Rechnung wurde nicht als E-Rechnung ausgestellt";
  switch on (saved through the settings form, which writes a fresh snapshot) → the next invoice archives
  as a hybrid, listed with `eInvoiceEnabled: true`, and its XML returns 200 with `unitCode="HUR"`.

**7b — the format: done.** `Company.eInvoiceFormat` (`HYBRID` | `BOTH`, default `HYBRID`) decides what an
email dispatch carries, and it is frozen in the snapshot next to the switch, so changing the format later
leaves documents already issued alone.

- `HYBRID` is the ZUGFeRD file alone: PDF/A-3 with the XML embedded, readable for the customer and
  machine-readable for their system. `BOTH` adds the same XML as its own attachment for a recipient whose
  system imports XML. An `XML`-only mode was considered and dropped: a customer-facing invoice that arrives
  as a file no human can read buys nothing that `BOTH` does not already cover.
- The archive is unaffected — **one original per document, always the hybrid**, one `sha256`. The extra
  attachment is `extractEInvoiceXml` of those same archived bytes, never a second rendering; two
  serializations of one invoice could differ by a byte and both be valid, and then the customer's copy and
  the archive's copy would be two documents (`lib/einvoice/attachments.ts`).
- A document archived as a plain PDF keeps a single attachment whatever the format says, so the fallback
  path does not depend on the setting.
- The POST (print) channel is unchanged: it prints the archived hybrid.
- **Verified**: `lib/__tests__/einvoice-attachments.test.ts` (one file for `HYBRID`, PDF + `.xml` for
  `BOTH`, the XML read out of the archived bytes, one file when there is no XML, a storno's filename) and
  the `send-invoice` route tests, which now assert the attachment list the mail provider receives.

### Phase 8 — the delivery date (done)

`BT-72` is the date the goods or services were **actually** delivered, which is neither the invoice date
nor the day the email left — and it is the date §14 Abs. 4 Nr. 6 UStG asks for when the two differ. The
German CIUS flags a document without it (`BR-DE-TMP-32`, a temporary rule: a hint today, a requirement
later).

- `Invoice.serviceDate` (a `date` column, nullable) with one optional field in the invoice form, a native
  `<input type="date">` — no picker dependency, and the value is already `YYYY-MM-DD`.
- **Empty means "the invoice date"**: the mapper states `serviceDate ?? createdAt` as `BT-72`, so nothing
  changes for anyone who leaves the field alone, and a December job invoiced in January can say December.
- The page prints `Leistungsdatum: …` on **every** document (`lib/pdf/service-date.ts`): the recorded date,
  else the invoice date, and on a storno the date of the document it reverses — never the day of the
  cancellation. It sits in the header block next to the invoice date, the same place the invoice preview
  (`InvoicePreviewSheet`) puts it, and both read the same helper. The XML states `BT-72` the same way
  (`serviceDate ?? issue date`), so the page cannot know less than its own machine-readable copy; printing
  nothing would leave the reader to infer a date the file already asserts.
- A storno copies the date of the document it reverses: the performance it takes back happened then.
- The XML gets the delivery group (`cac:Delivery` → `cbc:ActualDeliveryDate`), not a root element — the
  engine maps it to `ram:ActualDeliverySupplyChainEvent` in CII; writing it at the root is a type error
  there, which is how the difference was found.
- `BG-14` (a period instead of a single date) stays open: needed only for services billed per period, and
  a second date pair for a case nobody has asked for yet.

### Phase 9 — buyer and seller identifiers (done)

Two gaps that today bend or refuse an otherwise valid document, with no change to the arithmetic.

- **Seller identifier (BT-29).** BT-29 is the supplier number the buyer assigned ("Lieferantennummer"),
  so it is a trait of the customer: `Customer.sellerIdentifier`, frozen as `Invoice.sellerIdentifier`
  next to the customer fields. The mapper prefers it and keeps the tax-number fallback only while the
  field is empty. Emitted as `cac:PartyIdentification/cbc:ID`.
- **Electronic address (BT-34 / BT-49).** `Customer.electronicAddress` and `electronicAddressScheme`
  (frozen as `Invoice.customerElectronicAddress` / `customerElectronicAddressScheme` next to
  `customerEmail`), with the three schemes in `lib/einvoice/electronic-address.ts`: `EM` (email),
  `0204` (Leitweg-ID) and `0088` (GLN). The fields appear in the invoice form only while the e-invoice
  switch is on, next to the B2B checkbox, and only for a business customer; the autocomplete fills them
  from the customer master. An empty address falls back to the email under `EM`, as before; the
  unknown-scheme guard in `toPdfInvoice` keeps free text from the database out of the XML.
  A routing scheme makes the address required: the label drops "(optional)", and
  `electronicAddressErrorMessage` (the same helper the schema uses) reports a missing or wrongly
  shaped value while the user types. The form derives that message from the watched values instead of
  the resolver error, because react-hook-form only re-checks the field that changed and a schema
  refinement is skipped while another field fails with an aborting issue (an empty price).
- The refusal does not move: an XRechnung with no usable address is still `missingBuyerElectronicAddress`.
- **Verified**: `lib/__tests__/einvoice-mapping.test.ts` (scheme kept, fallback EM, XRechnung accepted
  without email when a Leitweg-ID is recorded, explicit seller identifier wins),
  `lib/__tests__/einvoice-engine.test.ts` (`cbc:EndpointID@schemeID="0204"`, `cac:PartyIdentification`)
  and `app/components/__tests__/InvoiceSectionB2B.test.tsx` (hidden for a private customer, label and
  message follow the scheme, picking a customer clears a stale message);
  `scripts/render-einvoice-fixtures.ts` gains the `leitweg-id` case for the KoSIT CI job.

### Phase 10 — reverse charge (§13b UStG) (done)

The one remaining case that changes what a document says. Implemented on 2026-12-20; the KoSIT job
covers the fixtures on the next push.

- **Buyer VAT ID first.** `Customer.vatId`, frozen as `Invoice.customerVatId`. BT-48 is useful on an
  ordinary invoice too and is mandatory under reverse charge (BR-AE-10, fatal). The form shows the field
  for a business customer, drops "(optional)" from its label once the switch is on, and checks the
  soft shape `^[A-Z]{2}[0-9A-Z]{2,12}$` while typing (`lib/vat-id.ts`); the number is stored
  upper-cased.
- **Per invoice, not per company.** `Invoice.taxTreatment: STANDARD | REVERSE_CHARGE`
  (`lib/tax-treatment.ts`), frozen with the document like `paidAtIssue`: a construction business bills
  Bauleistungen under §13b and material or other services at the standard rate, so the switch belongs
  to the transaction. The form offers it only for a company that charges VAT and a business customer;
  `POST /api/invoices` and the draft edit refuse anything else with `reverseChargeNotVatLiable`, and a
  private customer is refused by the schema.
- **Arithmetic.** `documentChargesVat(company.isSubjectToVAT, taxTreatment)` decides whether a document
  adds VAT: a §13b document never divides the stored price and shows no VAT, exactly like a §19
  company, whatever rate an item still carries. `computeInvoiceTotals` takes the treatment as an
  option, so PDF, preview and mapper stay on one path.
- **Mapper.** Every line becomes category `AE` with rate `0`, the exemption reason is
  `REVERSE_CHARGE_NOTE` from `lib/document-terms.ts` (the same constant the page prints), the buyer
  carries BT-48 on `cac:PartyTaxScheme` (VAT) and the delivery group (BG-15) repeats the buyer's
  address as the place of supply. The first CI run sent only the country (BT-80) there and the KoSIT
  validator rejected all four fixtures with BR-DE-10/11: the group must carry city (BT-77) and post
  code (BT-78). Totals stay net = gross. A `REVERSE_CHARGE` document without `customerVatId` is refused with
  `missingBuyerVatId`, one whose company does not charge VAT with `reverseChargeNotVatLiable`.
- **Page.** The §13b note prints where the §19 small-business note prints, the VAT column and the net /
  VAT / gross block disappear, and the buyer's VAT identifier is printed under the address; the HTML
  preview shows the same note. A storno copies `taxTreatment` and `customerVatId`.
- **Verified:** `lib/__tests__/invoice-totals.test.ts` (no VAT, no division), `einvoice-mapping.test.ts`
  (`AE`, exemption reason, BT-48, BG-15, refusals), `einvoice-engine.test.ts` (CII/UBL shape through the
  adapter), `zod-schema.test.ts`, the POST/PUT/storno route tests and
  `app/components/__tests__/InvoiceSectionReverseCharge.test.tsx`. `scripts/render-einvoice-fixtures.ts`
  gains `reverse-charge` and `reverse-charge-storno` (CII and UBL), `scripts/render-pdf-fixtures.ts`
  gains `reverse-charge.pdf`.
- **Done when** both fixtures pass and a company that never turns the treatment on issues byte-identical
  documents to today — the enum default keeps every existing row on `STANDARD`.

### Phase 11 — refund bookkeeping on a storno (done)

Implemented on 2026-12-21. The date decides the §17 correction period (UStAE 17.1 Abs. 2 S. 3) and is
bookkeeping only: it never trips the document.

- **Data.** `Invoice.refundedAt DateTime? @db.Date` (migration `20261221140000_add_invoice_refunded_at`),
  written only through `PATCH /api/invoices/[id]` with `{ refundedAt: "YYYY-MM-DD" | null }`. The route
  refuses a document that is not a storno (`refundOnlyForStorno`) and a storno whose original invoice was
  never paid (`refundOriginalNotPaid`); clearing the date is allowed. The change lands in `ActivityLog`
  (`type: "storno"`, `changes.refundedAt` old → new) and is published on the org channel as
  `invoice_refunded`.
- **List.** `GET /api/invoices` returns `refundedAt` on the row and `stornoOf.isPaid`, which is what
  decides whether the refund action exists: only money that was received can go back. A storno row of a
  paid invoice shows «Rückzahlung offen» until a date is recorded and «Erstattet am …» afterwards; the
  action menu offers «Rückzahlung erfasst» / «Rückzahlungsdatum bearbeiten», opening `RefundModal`
  (date input, default today; «Eintrag entfernen» clears the date). The modal is accessible like the
  other list modals — dialog role, focus trap, Escape.
- **Not in the XML or the PDF.** EN 16931 has no business term for the day a credit note was paid out;
  the storno already states the payment means and the amount to pay back, so a later refund never
  changes the archived bytes or the XML, and the customer-facing preview does not mention it.
- **Verified:** `app/api/invoices/[id]/__tests__/route.test.tsx` (record, move, clear, non-storno
  refusal, unpaid-original refusal, malformed date, audit trail) and
  `app/components/__tests__/InvoicesListSection.test.tsx` (pending badge and action, modal prefilled,
  recorded state and removal, no action for an unpaid original).

- Migrations hit production on merge (`pnpm start` runs `prisma migrate deploy`) — see
  [AGENTS.md](../AGENTS.md).

## 9. Dependencies and footprint

- `@e-invoice-eu/core` is ESM, Node ≥ 18, server-side only; our API routes already run on the Node runtime
  because of Prisma.
- ~20 MB unpacked, including `@cantoo/pdf-lib`, `ajv`, `xmlbuilder2` and `@e965/xlsx` (the last one only
  for spreadsheet input, which we never use — it stays in the image but never runs).
- Phase 1a added `@pdf-lib/fontkit` (~1 MB server-side) and `assets/fonts/` (~830 KB of TTF). Both are
  needed at render time, not in the browser bundle.
- Phase 1b added no dependency: the sRGB profile is generated at runtime, and veraPDF runs only in CI.
- Phase 4 added no dependency either. The engine brings `@cantoo/pdf-lib` for building the hybrid, but
  declaring it directly scored 45/100 on Socket's supply-chain axis (the project's floor is 50), and the
  only thing we needed from it was reading an attachment back. `extractEInvoiceXml` now does that with the
  `pdf-lib` the renderer already uses, plus `node:zlib`, and the fixture script checks it against a real
  engine-produced hybrid on every push.
- The fonts sit in `assets/`, not `public/`: they are a server-side asset and must not be downloadable.
  The Dockerfile copies the whole repository, so they are in the image without a build step.
- Pin the version and let Dependabot watch it: the EN 16931 rule sets change (XRechnung 3.0 → 3.0.x), and a
  new engine version may change output in ways the validators in CI will catch.

## 10. Tests

- `lib/__tests__/pdfa.test.ts`: the generated sRGB profile (signatures, the nine tags, the shared tone
  curve, tag bounds) and `markAsPdfA3` (the `pdfaid` claim, the info/XMP agreement, the output intent, the
  trailer identifier, running twice).
- `scripts/render-pdf-fixtures.ts` + the `pdfa` CI job: veraPDF `-f 3b` over an invoice, a storno, a
  reminder and a multi-page invoice, and it must PASS. This is the gate that keeps a font or colour
  regression from reaching the archive; the long one doubles as the pagination check.
- `lib/einvoice/to-einvoice.ts`: the mapper — standard rate, gross→net, mixed rates and grouping, the
  `TaxExclusiveAmount` = Σ lines invariant, §19, zero rated, storno (type 381, sign flip, magnitude equal to
  the page, reference to the original), identifiers, dates, the paid-at-issue totals and the refusals —
  including a credit note that does not say what it reverses; and `lib/__tests__/invoice-totals.test.ts` for
  the per-line rounding it depends on.
- `lib/__tests__/einvoice-engine.test.ts`: the adapter — no hand-written profile identifier, amount
  formatting and currency attributes, the price precision R120 needs, the contact and tax schemes, the
  BT-29 fallback, §19, the paid-at-issue transfer, the payment means fallback and the storno reference.
- `app/api/invoices/[id]/e-invoice/__tests__/route.test.tsx`: 401, 404 for a foreign invoice, 400 for an
  unknown format, the happy path returning `application/xml`, and 409 for missing seller data.
- `scripts/render-einvoice-fixtures.ts` + the `xrechnung` CI job: invoice, paid-at-issue §19 invoice and
  storno, each as CII and UBL, validated by the KoSIT validator (schema, EN 16931 Schematron,
  XRechnung 3.0.2 Schematron). This is the gate; a rule change upstream shows up here, not in the inbox
  of a customer.
- `lib/__tests__/units.test.ts`: the unit list — the default `C62` is in it, every abbreviation is
  printed, a missing code prints nothing, and only the offered codes are accepted.
- `lib/__tests__/einvoice-mapping.test.ts` also pins `BT-130`: a chosen unit reaches the line, a line
  without one becomes `C62`. The PDF fixtures use `HUR`/`C62` on the invoice and cycle all four codes
  through the 40-line invoice, so both print paths and the pagination are covered by the `pdfa` job.
- `scripts/render-pdf-fixtures.ts` also renders a hybrid storno and compares the credit note's page total
  with the XML's `DuePayableAmount`, failing on any difference above half a cent.
- `lib/__tests__/einvoice-hybrid.test.ts`: the walk over the embedded-file tree — both attachment names
  the standard allows, a flat and a nested name tree, a compressed and an uncompressed stream, a plain PDF
  and an unrelated attachment — plus the refusal path of `tryToXRechnung`. The engine itself is covered by
  the fixtures, not here: it builds buffers with `TextEncoder`, which in jsdom runs into the cross-realm
  `instanceof Uint8Array` trap.
- `app/api/invoices/[id]/pdf-invoice/__tests__/route.test.tsx`: the hybrid is what gets archived and
  served, a preview renders it without archiving, and an invoice that cannot be an e-invoice keeps its
  plain PDF.
- `app/api/invoices/[id]/send-invoice/__tests__/route.test.tsx`: the emailed attachment and the archive are
  the hybrid, not the plain rendering — the channel that production actually uses.
- `app/api/invoices/[id]/dispatch/__tests__/route.test.tsx`: the explicit print dispatch archives and
  returns the same hybrid.
- `app/api/invoices/[id]/e-invoice/__tests__/route.test.tsx`: the archived XML wins over a fresh
  rendering, a plain archive falls back to rendering, and a UBL request never reads the archive.
- Together: the archived hybrid passes veraPDF, its extracted XML passes the KoSIT validator, and both
  come from the bytes whose `sha256` is in `ActivityLog`.

## 11. Out of scope

- Receiving and reading e-invoices — this is an issuing tool.
- Peppol or another delivery network; we send email and post.
- Other countries' mandates (Italy, Poland, Belgium, France route through national platforms).
- Credit notes that are not a storno (price reductions, wrong address) — proposed as type `384` in
  [rechnungskorrektur.md](rechnungskorrektur.md); deferred on 2026-12-20 until a real case needs it.
- Intra-community supplies and exports stay out of scope — the engine supports them, our data model has
  no field for them yet.

## 12. Open questions

**Work order decided on 2026-12-20:** Phase 9, the draft edit of
[rechnungskorrektur.md](rechnungskorrektur.md) §5, Phase 10 and Phase 11 are done, which answers items 1,
2, 3 and 4. What remains is `BG-14`, which waits for demand. The `CORRECTION` document of
[rechnungskorrektur.md](rechnungskorrektur.md) §4 is deferred until a real case needs it — no deadline
forces it — and its settled decisions stay in § 5.7 and § 6 there.

1. **Reverse charge (§13b UStG)** — construction and similar trades need it; the data model needs the
   buyer's VAT ID and a tax treatment per document first. Done in Phase 10.
2. **Refund date** — a paid invoice that is stornoed eventually triggers a payout; the refund date is
   bookkeeping only (`Invoice.refundedAt`, no XML term exists for it). Done in Phase 11.
3. **Electronic addresses (BT-34 / BT-49)** — the customer's email is the only identifier we hold, so it
   is sent with EAS scheme `EM` and a customer without an email cannot receive an XRechnung. A Leitweg-ID
   or GLN would be the real answer for public-sector buyers. Done in Phase 9.
4. **Seller identifier (BT-29)** — filled from the tax number only when BT-30 and BT-31 are both absent,
   because BR-CO-26 (fatal) does not accept BT-32 on its own. Done in Phase 9 as a customer field.
5. **Billing period (`BG-14`)** — a period instead of a single delivery date; only needed for services
   billed per period, see Phase 8.

## 13. Sources

- EN 16931 / XRechnung 3.0 — https://xeinkauf.de/xrechnung/
- Factur-X / ZUGFeRD — https://www.ferd-net.de/standards/zugferd
- BMF FAQ E-Rechnung — https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html
- `e-invoice-eu` documentation — https://gflohr.github.io/e-invoice-eu/
- Supported formats (profiles, customization IDs) — https://gflohr.github.io/e-invoice-eu/en/docs/basics/supported-formats/
- veraPDF — https://verapdf.org/
- KoSIT validator — https://github.com/itplr-kosit/validator (release jar pinned by sha256 in CI)
- XRechnung validator configuration — https://github.com/itplr-kosit/validator-configuration-xrechnung
