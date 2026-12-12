# E-invoicing (E-Rechnung): engine, mapping and rollout

Not implemented. This file records the decision, the evidence behind it and the order in which the work
makes sense. The legal context — who has to issue and receive e-invoices when, what counts as content —
is in [invoicing-rules.md](invoicing-rules.md) §3 "E-invoicing"; the frozen-document model we have to fit
into is in [architecture.md](architecture.md) §F "Document archive".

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
| Quantity unit         | free number, no unit                                                           | unit code (BT-130), e.g. `C62` (Stück), `HUR` (Stunde), `DAY`   |
| Country               | ISO 3166-1 alpha-2 as of 12.12.2026 (`DE`), displayed through ICU              | the same code, copied into BT-40 / BT-55                        |
| House number          | own field `customerHouseNumber`                                                | folded into `StreetName`; `BuildingNumber` is not in the schema |
| Seller tax identifier | `Company.ustId` **or** `Company.steuernummer`, both optional                   | at least one is mandatory (BT-31 / BT-32)                       |
| Contact (XRechnung)   | `Company.phone`, `Company.email`; no contact person                            | BG-6: contact point, name (BT-41/42/43)                         |
| Buyer reference       | none                                                                           | `BT-10` is mandatory in XRechnung                               |
| Delivery date         | not recorded                                                                   | optional (BT-72); empty element is accepted but flagged         |
| Due date              | implied by the payment note ("30 Tage")                                        | `cbc:DueDate`, derived from issue date + term                   |
| Storno amounts        | stored as **negative quantities**                                              | 381/384 with positive amounts (see §7)                          |

Rounding has to be defined once: net line amounts are rounded per line, the tax breakdown sums those
rounded amounts, and `PayableAmount` must equal `TaxInclusiveAmount`. The engine validates this, so a
mismatch surfaces as a hard error rather than as a wrong document.

Small business (§19 UStG) is a supported case, not an exception: tax category `E`, rate `0`, and
`cbc:TaxExemptionReason` with the wording already used on the PDF
("Kleinunternehmer gemäß § 19 UStG"). It must be the _same_ wording, or the XML and the page disagree.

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

### Phase 2 — mapping layer

- New `lib/einvoice/` with a pure `toEInvoice(invoice, companySnapshot, customer)` returning the engine's
  internal format.
- Gross → net conversion with a single rounding helper, tax breakdown per rate, §19 exemption, address
  normalisation, unit codes, due date.
- Country codes are already stored as ISO 3166-1 alpha-2 (Phase 1c), so `BT-40`/`BT-55` are a copy, not a
  lookup.
- Golden-file tests: §19, 19 %, 7 %, mixed rates, multiple lines, storno.
- **Done when** the mapper is covered by tests and contains no `prisma` import.

### Phase 3 — XRechnung XML

- `GET /api/invoices/[id]/e-invoice?format=xrechnung` returning XML, scoped like the PDF route.
- Refuse with a clear 409 when the company has no tax identifier or the customer country cannot be
  resolved, instead of emitting a document a validator will reject.
- Validate the output in CI with an independent implementation (KOSIT validator or Mustang), not only with
  the engine's own checks.
- **Done when** fixtures pass the external validator and the route has route tests for 401/403/404/409.

### Phase 4 — hybrid ZUGFeRD PDF

- Generate the PDF/A-3 with the embedded XML in the same request that archives it (§5).
- Keep `documentType` unchanged; the archived bytes become the hybrid file.
- Offer the XML of an archived hybrid document by extracting it, so both serializations always agree.
- **Done when** the archived file passes veraPDF _and_ its XML passes the EN 16931 validator, and the
  `sha256` matches both.

### Phase 5 — storno e-invoice

- Type code 381, positive amounts, `BillingReference`, original date.
- **Done when** the storno fixture passes the validator and totals match the PDF line by line.

### Phase 6 — UI and settings

- Company settings: make "USt-IdNr **or** Steuernummer" a requirement for issuing e-invoices, add the
  contact person if XRechnung is offered.
- Invoice form: a unit per line (Stück / Stunde / Tag) instead of silently defaulting everything to `C62`.
- List actions: "E-Rechnung (XML)" and, per Phase 4, "E-Rechnung (PDF)".
- German copy in `messages/de.json`: `E-Rechnung`, `XRechnung`, `ZUGFeRD`.
- **Done when** a company without the required fields sees why it cannot issue one, not a validator error.

### Phase 7 — rollout

- Ship behind an organisation-level switch; the format choice (XML, hybrid, both) is a company setting.
- No retroactive conversion: an existing archived PDF stays as it is. Only the issuer can turn an invoice
  into an e-invoice, so re-rendering someone else's archived document is out of the question anyway.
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
- `lib/__tests__/einvoice-mapping.test.ts`: golden files per case (§19, 19 %, 7 %, mixed, multi-line,
  storno), the net conversion and its rounding, address and country normalisation.
- `app/api/invoices/[id]/e-invoice/__tests__/route.test.tsx`: 401/403/404, 409 for missing tax identifier,
  the happy path returning `application/xml`.
- CI job: veraPDF for PDF/A-3, the external validator for the XML.
- A regression test that the archived hybrid PDF's `sha256` equals the served bytes and the hash recorded
  in `ActivityLog`.

## 11. Out of scope

- Receiving and reading e-invoices — this is an issuing tool.
- Peppol or another delivery network; we send email and post.
- Other countries' mandates (Italy, Poland, Belgium, France route through national platforms).
- Credit notes that are not a storno (price reductions, wrong address) — same mapper, another type code.
- Reverse charge, intra-community supplies and exports. The engine supports them; our data model has no
  field for them yet.

## 12. Open questions

1. **Buyer reference (BT-10)** — mandatory in XRechnung. Small businesses have no Leitweg-ID; using the
   invoice number or "n/a" is accepted in practice but should be a deliberate choice.
2. **Contact person (BT-42)** — Company has phone and email but no name. Use the company name, or add a
   field?
3. **Units** — default everything to `C62`, or ask per line? Hours (`HUR`) and days (`DAY`) are common in
   services and change what the recipient reads.
4. **Reverse charge (§13b UStG)** — construction and similar trades need it; the data model needs a tax
   category per line first.
5. **Do we require the hybrid PDF or offer XML only?** Hybrid is friendlier for the recipient; XML alone is
   cheaper to ship.
6. **Refund date** — a paid invoice that is stornoed eventually triggers a payout; the XML wants the
   payment means, the app has no refund tracking (already a backlog item).

## 13. Sources

- EN 16931 / XRechnung 3.0 — https://xeinkauf.de/xrechnung/
- Factur-X / ZUGFeRD — https://www.ferd-net.de/standards/zugferd
- BMF FAQ E-Rechnung — https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html
- `e-invoice-eu` documentation — https://gflohr.github.io/e-invoice-eu/
- Supported formats (profiles, customization IDs) — https://gflohr.github.io/e-invoice-eu/en/docs/basics/supported-formats/
- veraPDF — https://verapdf.org/
