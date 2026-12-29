# E2E tests (Playwright)

The unit suite mocks auth, Prisma and Mailjet. `tests/e2e/` runs the built app
against a real PostgreSQL database and a real browser, covering the behaviour
that only exists when those layers meet: better-auth cookies and redirects, the
email links, the database hooks and the archived documents.

## Running

```bash
docker compose up -d   # PostgreSQL on localhost:5432
pnpm test:e2e
```

- The suite builds the app (`pnpm build`) and starts it on port `3100`
  (`next start`), so a local dev server on `3000` is unaffected.
- It owns the `invoicedb_e2e` database: `tests/e2e/global-setup.ts` drops its
  `public` schema, runs `prisma migrate deploy` and empties the mail outbox on
  every run. The helper refuses any database whose name does not contain `e2e`;
  override the connection with `E2E_DATABASE_URL`.
- Chromium is installed once with `pnpm exec playwright install chromium`.
- `test-results/`, `playwright-report/` and `.e2e/` are gitignored.

## Test-only switches

The e2e server runs with two environment switches that exist for no production
deployment (see [AGENTS.md](../AGENTS.md)):

| Variable                 | Effect                                                                           |
| ------------------------ | -------------------------------------------------------------------------------- |
| `E2E_EMAIL_OUTBOX`       | `sendAuthorizationEmail` appends mails to `.e2e/outbox.jsonl` instead of Mailjet |
| `E2E_DISABLE_RATE_LIMIT` | turns off the better-auth rate limiter so specs can sign in back to back         |

Other env values (Mailjet keys, Ably key, `DB_ENCRYPTION_KEY`, better-auth
secret) are placeholders. The fake Ably key still lets `Ably.Rest` call ably.io
and log a `404 e2eapp` line; the company logo URL also 404s because no logo is
uploaded. Both are expected noise in the server output.

## Specs

| Spec                      | Covers                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.spec.ts`            | First user becomes verified `superadmin`; protected account rejects update/delete by another admin; expired timer cookie redirects via `proxy.ts`; password reset via letter                                                                                                                                                                                            |
| `invite.spec.ts`          | Admin-created admin (`welcome=true`), member sign-up with invite `token`, forgot-password carrying `inviteToken`, resend verification carrying the invite `token`                                                                                                                                                                                                       |
| `company.spec.ts`         | `/company` opens read-only with the full grouped details; edit mode lives in `?edit=1` and warns before leaving unsaved changes, saving shows the changed fields + warning, cancel keeps edits unsaved, confirm stores; the logo is changed on `/company/logo` and survives navigation                                                                                  |
| `invoice-form.spec.ts`    | Form through the UI: reverse charge §13b (VAT ID required, no tax rate, preview/XML category AE), Kleinunternehmer §19 (no tax rate, price not divided), unit select (HUR/LS), private customer checkbox hides e-invoice fields and stays a plain PDF                                                                                                                   |
| `invoice.spec.ts`         | First PDF download archives bytes (`sha256`, `DocumentArchive`), second download serves the archive; hybrid PDF + XML for a business customer; private customer gets 409                                                                                                                                                                                                |
| `onboarding.spec.ts`      | A user without a company is kept on `/onboarding` (direct `/`, `/invoices`, `/invoices/new`, `/company` redirect there; nav hides the company links, profile links back); `/profile` shows the localized account details and saves a renamed account; saving the company form opens `/invoices/new`, the list links back, then the dashboard and `/company` routes work |
| `storno.spec.ts`          | Full storno from the list (numbering, negative lines, original untouched and cancelled, immutable afterwards); partial storno and remaining quantities; B2C storno stays PDF                                                                                                                                                                                            |
| `email-templates.spec.ts` | Admin creates a custom template on `/organization/<id>/admin?tab=templates` (name, purpose, subject, HTML source), edits it inline and deletes it after confirmation; the stored `email_template` row carries the sanitized body                                                                                                                                        |
| `wcag.spec.ts`            | axe-core WCAG 2.1 A/AA scan of `/sign-in`, `/invoices`, `/invoices/new` and `/company` in light/dark theme, validation errors and the company change dialog; 320 px reflow; reduced motion; invalid-field border/label colours and the skip link                                                                                                                        |

## Conventions

- `workers: 1`, `retries: 0`, one shared database that is only reset at the
  start: a retry would re-run the first-user test against seeded data.
- `auth.spec.ts` must stay first (alphabetically it is): it asserts the
  first-user-superadmin rule on an empty database.
- Every other test creates its own users, company and documents through the API
  helpers (`tests/e2e/helpers/`), so running a single spec works. Emails must
  stay unique inside the file because the database survives between tests.
- The invoice list defaults to the `invoice` type filter; storno rows need the
  filter switched to `all` (`#invoice-type-filter`).
- Each browser context uses `locale: "de-DE"`, because `LanguageSwitcher` seeds
  `NEXT_LOCALE` from `navigator.language` on the first page view.
- `wcag.spec.ts` runs `@axe-core/playwright` with the WCAG 2.1 A/AA tags over
  the rendered production build. Automated checks catch only part of the
  requirement; keyboard and screen-reader passes stay manual.

## CI

`.github/workflows/tests.yml` runs the `e2e` job with a `postgres:18` service
and uploads the Playwright HTML report as an artifact. The job is independent of
`test`, `pdfa` and `xrechnung`; those gates stay authoritative for compliance.

The Docker production build excludes `tests/` but `next build` type-checks every
file matched by `tsconfig.json`, so `playwright.config.ts` is listed in
`.dockerignore` as well. A test config that imports something from `tests/` would
otherwise fail the image build with `Cannot find module`.

## Next steps

1. **Manual accessibility checks** — axe-core, dark-theme, reflow, reduced
   motion and keyboard dialog/autocomplete checks are covered by E2E. The
   remaining NVDA smoke test and manual keyboard/visual pass live in
   [a11y-manual-checklist.md](a11y-manual-checklist.md); WCAG 2.1 AA is a
   product requirement ([product.md](product.md)).
2. **Draft editing** — `PUT /api/invoices/[id]` and `DraftEditModal`: edit before
   the first download, 409 afterwards (the storno spec already asserts the
   rejected paths).
3. **Email dispatch and dunning** — extend the outbox seam to
   `sendOrganizationEmail`, then cover send-invoice, payment reminders and the
   extra `.xml` of the `BOTH` dispatch format.
4. **Housekeeping** — cache Playwright browsers in CI and decide whether the
   fake Ably calls should be intercepted to keep the server log readable.
