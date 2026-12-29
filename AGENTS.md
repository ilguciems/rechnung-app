# Agent guide: rechnung-app

Local-first invoice generator for German small businesses: Next.js 16 (App Router), TypeScript, Prisma + Postgres, better-auth.

This file is the entry point. Deeper material lives in:

| Doc                                                      | Contents                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)             | Auth internals, ACL, invite flows, data layer, debugging recipes          |
| [docs/e-invoicing.md](docs/e-invoicing.md)               | E-Rechnung: engine choice, data mapping, phased plan                      |
| [docs/invoicing-rules.md](docs/invoicing-rules.md)       | German invoice rules: payment status, corrections, retention, e-invoicing |
| [docs/rechnungskorrektur.md](docs/rechnungskorrektur.md) | Rechnungskorrektur: legal frame and proposal for corrected invoices       |
| [docs/storno.md](docs/storno.md)                         | Storno documents: model, numbering, API, PDF, rollout, tests              |
| [docs/e2e.md](docs/e2e.md)                               | Playwright E2E: running, test-only switches, specs, conventions, backlog  |
| [docs/product.md](docs/product.md)                       | Users, brand, design principles, WCAG AA requirements                     |
| [docs/ui.md](docs/ui.md)                                 | Buttons, modals, form controls, and shared UI conventions                 |
| [README.md](README.md)                                   | User-facing overview, setup, deployment                                   |
| `node_modules/next/dist/docs/`                           | Bundled Next.js 16 guides — authoritative over your training data         |

## Ground rules

- **Language:** everything committed is English — code, comments, docs, commit messages. Only user-facing UI copy is German (`messages/de.json`).
- **Package manager is pnpm** (pinned in `packageManager`). Never use `npm install` or bare `npx`; use `pnpm` and `pnpm exec`.
- **Line endings are LF** (`.gitattributes`, `.editorconfig`, `files.eol`). Biome enforces formatting.
- **Never edit `app/generated/prisma/**`** — it is produced by `prisma generate` and is gitignored.
- **Pushing to `main` deploys to production.** Dokploy watches the branch and runs `pnpm start`, which executes `prisma migrate deploy` — a merged migration hits the live database immediately. It only rebuilds when a watched path changes (`app/**`, `lib/**`, `prisma/**`, `messages/**`, `public/**`, configs, `package.json`/lockfile, `Dockerfile`); documentation-only commits (README, `docs/`, `AGENTS.md`) do not trigger a deploy.

## Agent permissions

Terminal rules live in VS Code User settings (`chat.tools.terminal.autoApprove`), not in this repository, because that is where the Agent Host reads them. This section records the split so a session neither stalls on routine commands nor assumes more access than it has.

- **Runs without asking:** the verification loop and read-only inspection — `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm doctor`, `pnpm exec biome|vitest|tsc`, `pnpm exec prisma generate|validate|migrate status|migrate diff`, `docker compose up|ps|logs`, read-only `git` (`status`, `log`, `diff`, `show`, `branch`, `remote`), `git add`/`git commit`/`git checkout -b`, read-only `psql`, and the PowerShell inspection cmdlets (`Get-*`, `Select-String`, `Test-Path`, `Measure-Object`).
- **Always asks:** anything that leaves this machine or rewrites state — `git push`, `git reset`, `git clean`, `git branch -D`, `gh`, `pnpm install|add|remove|publish`, `prisma migrate dev|deploy|reset`, `prisma db push`, `docker exec`, `docker compose down`, `docker volume`, `npm`, `npx`, `curl`, and any `psql` statement that is not a `SELECT`.
- **Never treat a rule as review.** Auto-approval decides _whether a command runs_, not whether the change is correct; still verify the outcome. Pushing to `main` deploys to production, so it stays a human decision.

## Commands

| Task             | Command                                                                                |
| ---------------- | -------------------------------------------------------------------------------------- |
| Install          | `pnpm install`                                                                         |
| Dev server       | `pnpm dev` → http://localhost:3000                                                     |
| Build            | `pnpm build`                                                                           |
| Production start | `pnpm start` (migrates, then serves)                                                   |
| Tests            | `pnpm test --run` (one shot); `pnpm test` watches                                      |
| E2E              | `pnpm test:e2e` (Playwright; real Postgres `invoicedb_e2e`, port 3100)                 |
| Lint / format    | `pnpm lint` / `pnpm format`                                                            |
| Deep diagnostics | `pnpm doctor` (react-doctor score and findings)                                        |
| Prisma           | `pnpm exec prisma generate`, `pnpm exec prisma migrate dev`, `pnpm exec prisma studio` |
| Local DB         | `docker compose up -d`                                                                 |
| Demo statistics  | `pnpm exec tsx scripts/seed-demo-statistics.ts --email <admin> --wipe` (local DB only) |

## Repository map

| Path                                   | Contents                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `app/`                                 | App Router pages, route handlers in `app/api/**`, shared components                                                                 |
| `assets/fonts/`                        | Liberation Sans for the PDF renderer (SIL OFL, see `OFL.txt`); server-side only, never served                                       |
| `lib/`                                 | `auth.ts` / `auth-client.ts` (better-auth), `permissions.ts` (ACL), `prisma-client.ts`, `zod-schema.ts`, `email-templates/`, `pdf/` |
| `hooks/`, `store/`, `utils/`, `types/` | TanStack Query hooks, jotai atoms, helpers, shared types                                                                            |
| `i18n/`, `messages/`                   | next-intl config and German translations                                                                                            |
| `prisma/`                              | `schema.prisma` is the source of truth; migrations in `prisma/migrations/`                                                          |
| `tests/`                               | msw mocks and test helpers; `tests/e2e/` holds the Playwright specs                                                                 |
| `doctor.config.json`                   | react-doctor config; excludes `.agents/**` (gitignored third-party skill bundles) from the scan                                     |

## Invariants you must not break

- **First user becomes `superadmin`** (`databaseHooks.user.create.before`). Users in `GLOBAL_PROTECTED_ROLES` cannot be updated or deleted — the hook throws `APIError("FORBIDDEN")`.
- **Email verification is required** before sign-in (`requireEmailVerification`).
- **Invite links span three forms**: `token` / `inviteToken` / `welcome` params are read by `ForgotPasswordForm`, `ResetPasswordForm` and `RefreshVerificationForm`. Changing a link in an email means checking all three.
- **The Prisma schema must match what better-auth expects.** A mismatch is logged as `[Better Auth]: Prisma schema mismatch` at startup — for example `session.impersonatedBy` is required by the admin plugin. Identity columns for credential accounts stay `account.accountId`; the `providerAccountId` / `issuer` fields apply only to OAuth providers, which this app does not use.
- **Roles:** `superadmin` / `admin` get `adminAc.statements`, `user` gets nothing. New admin permissions arrive through `defaultStatements`, so they do not need to be copied by hand.
- **Customer identity is `(companyId, normalizedKey)`** — the key is the md5 from `lib/customer-key.ts` over the normalized address fields, including the country and the optional address supplement. The backfill migrations build the same hash in SQL, so normalization changes must update both, and customer numbers come from `company.lastCustomerNumber`. Any change to how an address field is stored means recomputing `normalizedKey` in the same migration — otherwise the next invoice for an existing customer gets a duplicate with a fresh number.
- **Countries are stored as ISO 3166-1 alpha-2** (`DE`, not `Deutschland`): `lib/countries.ts` holds the list, `CountrySelect` picks it, `getCountryName` renders the German label with ICU. An e-invoice carries `BT-40`/`BT-55` as alpha-2, so never write a name into `country` / `customerCountry`.
- **Money and tax rates are `numeric`, not floats.** `Item.unitPrice` is `Decimal(12, 2)`, all tax rates are `Decimal(5, 2)`. Prisma returns `Decimal`, so convert with `toAmount` / `toRate` from `lib/money.ts` wherever a value leaves the database (API responses, PDF, sums) and use `roundAmount` for totals.
- **A position's unit is a UN/ECE Rec. 20 code, never free text.** `lib/units.ts` is the single list (`C62`, `HUR`, `DAY`, `LS`) shared by the form's select, the abbreviation the PDF and the preview print, and `BT-130` in the e-invoice. `Item.unitCode` stays nullable: rows written before the column existed print a bare number, and the mapper falls back to `C62`. Never show a raw code to a customer and never add a code a validator does not know.
- **A company that does not charge VAT never divides.** With `isSubjectToVAT === false` the stored price is already the amount owed, so `getItemNetTotal` returns the gross sum whatever rate an item still carries — otherwise the printed rows and the total disagree. New positions get no rate either: the form and `POST /api/invoices` both drop it for such a company.
- **Payment status is not an invoice field.** It is bookkeeping state and must not change the customer-facing document — see [docs/invoicing-rules.md](docs/invoicing-rules.md). The same holds for `Invoice.refundedAt` on a storno (the refund date of §17): bookkeeping only, never on the PDF, the preview or in the XML.
- **Issued invoices are immutable.** Corrections are separate documents (`Rechnungskorrektur` / `Stornorechnung`), never an edit or delete of the original; note that `Gutschrift` in §14 Abs. 2 S. 5 UStG means self-billing by the customer.
- **Every outgoing customer e-mail goes through `lib/email-templates/`.** The dialog renders a template (system or the organization's own) and posts `to` / `subject` / `html`; `prepareEmailForSend` is the only way HTML reaches Mailjet — it sanitizes against the whitelist, wraps it in the shell and derives the plain-text part. `send-invoice` and `send-reminder` require `subject` and `html` and never invent a subject. Template bodies and token values are never trusted raw: see [docs/architecture.md](docs/architecture.md) §F "Email templates".
- **Every rendered PDF claims PDF/A-3B and has to keep passing.** `markAsPdfA3` from `lib/pdf/pdfa.ts` must run in any new generator, and the `pdfa` CI job runs veraPDF over `scripts/render-pdf-fixtures.ts` output — a font swap or a raw colour space change breaks that gate, not the page. pdf-lib checks bytes with `instanceof Uint8Array`, so bytes from `node:zlib` or `TextEncoder` need a fresh array first.
- **Every issued e-invoice has to keep passing the KoSIT validator.** `lib/einvoice/to-einvoice.ts` maps the frozen document to a neutral EN 16931 model, `to-engine.ts` adapts it to `@e-invoice-eu/core`, and the `xrechnung` CI job runs the official validator over `scripts/render-einvoice-fixtures.ts`. The engine's own `ValidationService` only checks its JSON against ajv — it is not an XRechnung validator, so it cannot replace that gate. Never write `cbc:CustomizationID` or `cbc:ProfileID` by hand: the engine derives both from the requested format. A document paid at issue carries `PrepaidAmount` and nothing due; a later payment is bookkeeping and never reaches the XML.
- **The archived file _is_ the e-invoice.** Every dispatch path renders it through `renderArchivedInvoice` (`lib/archived-document.ts`): the XML is attached before `document_archive` gets its row, so one document has one original and one `sha256`; the preview and the email attachment serve exactly the archived bytes. A route that renders its own PDF would give one invoice two originals depending on the channel — never do that. `GET /api/invoices/[id]/e-invoice` reads the XML back out of the archive instead of rendering it again — a UBL request is the only exception, because a hybrid file carries CII. An invoice that cannot be an e-invoice is archived as a plain PDF; that is not an error.
- **The e-invoice switch is per company and frozen per document.** `Company.eInvoiceEnabled` decides whether a seller issues e-invoices at all; the value is copied into `CompanySnapshot` when the document is issued, so turning it on later leaves every archived PDF alone and `GET /api/invoices/[id]/e-invoice` answers 409 for documents issued while it was off. Turning it on needs a tax identifier plus contact person, phone and email — `lib/einvoice/readiness.ts`, checked both by the settings form and by `PATCH /api/company`. The dispatch format (`HYBRID` | `BOTH`) is frozen the same way, and the extra `.xml` of `BOTH` is extracted from the archived hybrid, never rendered again. **A private customer never gets an e-invoice**: `Invoice.customerIsBusiness` is frozen at issue (default `true`, absent counts as business), `toEInvoice` refuses a `false` with `privateCustomer`, the document archives as a plain PDF and a storno copies the flag.

## Verification before committing

1. `pnpm lint`
2. `pnpm typecheck`
3. `pnpm test --run`
4. `pnpm build` — required for anything touching routes, config, or dependencies
5. `pnpm test:e2e` — Playwright against the built app and real Postgres (`docker compose up -d`; it wipes the `invoicedb_e2e` database and refuses a database name without `e2e`). Required for auth, invite links, proxy, storno and document dispatch/archive changes. The specs create their own users and companies through the API, so `auth.spec.ts` must stay first (it asserts the first-user-superadmin rule on an empty database).

The e2e server runs with two test-only switches: `E2E_EMAIL_OUTBOX` makes `sendAuthorizationEmail` append mails to `.e2e/outbox.jsonl` instead of calling Mailjet, and `E2E_DISABLE_RATE_LIMIT` disables the better-auth limiter so specs can sign in several users within seconds. Never set either on a real deployment.

Keep changes small and run the smallest useful command first; see the debugging recipes in [docs/architecture.md](docs/architecture.md).

## Commit messages

Every commit follows [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

- **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- **Scope** is optional and lowercase: `fix(auth): …`, `perf(admin): …`, `feat(chart): …`.
- **Description:** imperative mood, lower case, no trailing period, ≤ 72 characters. It continues the sentence "this commit will …".
- **Body:** optional, separated by a blank line; explain _why_, wrap at 72 characters.
- **Breaking change:** append `!` after the type/scope (`feat(api)!: …`) and/or add a `BREAKING CHANGE: <description>` footer.
- **Footers:** one per line, `Token: value` — for example `Refs: #123`. Keep the `Co-authored-by:` trailer last.
- A commit does exactly one thing; unrelated changes belong in separate commits.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
