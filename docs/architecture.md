# Context: rechnung-app

## A) Quick Start

**Stack**

- Next.js (App Router) + TypeScript
- UI: Tailwind + components in `app/components/*`
- Data: Prisma + Postgres
- Auth: **better-auth** (server config in `lib/auth.ts`, client in `lib/auth-client.ts`)
- Email: Mailjet (`node-mailjet`) via utils
- i18n: `next-intl`

**Scripts**

- `pnpm dev`
- `pnpm build`
- `pnpm start` (runs `prisma migrate deploy` before starting)
- `pnpm test` / `pnpm test:ui`
- `pnpm lint` / `pnpm format`

**Environment**

- See `env.example` (key values: database/email/callback URL, etc.)

---

## B) Architecture (how the project is organized)

**Entry points**

- `app/layout.tsx` — RootLayout:
  - `next-intl` (`NextIntlClientProvider`)
  - theme (`next-themes`, `getThemeScript`, `ThemeProvider`)
  - global providers + UI shell:
    - `LogoutWrapper`
    - `TimerProvider` (`context/TimerContext.tsx`)
    - `Providers` (`app/providers.tsx`) — React Query
    - `RealtimeProvider` + `RealtimeNotifications`
    - the app shell: `SideNav` (navigation, desktop only) next to a column with
      `Header` (brand, status and settings) and `main`
    - `SessionTimerUI`, `Toaster`

**Routes**

- `app/(app)/layout.tsx` guards the routes that need an organization and a company:
  `/` (dashboard), `/invoices` (list), `/invoices/new` (new invoice form), `/company`
  and `/company/logo` (read-only company view for every role; admins get a
  «Bearbeiten» button that opens `?edit=1` and a logo action that opens the upload page,
  members never leave the read-only view). Leaving edit mode with unsaved changes asks
  for confirmation; saving an edit first opens a confirmation modal with the changed
  fields (before → after) and a warning that only new invoices pick the data up.
  A logged-in account without a company is sent to
  `/onboarding`; a global admin without a company goes to `/admin`. The root page
  still redirects global admins to `/admin`.
- `app/(app)/page.tsx` — the dashboard: `DashboardSection` renders the summary
  cards, the overdue list and the recent documents from `GET /api/dashboard`
  (`app/api/dashboard/route.ts`). Receivables are dispatched open invoices plus
  any partial storno; unsent drafts are counted separately. The Mahnwesen rule
  lives in `lib/invoice-overdue.ts` and is shared by the list, the statistics
  endpoint and the dashboard; `overdueInvoiceWhere` expresses the same rule as a
  Prisma filter for paging.
- `app/onboarding/page.tsx` renders the company form, the pending-invite warning and
  the welcome box. Saving the first company redirects to `/invoices/new`; creating an
  invoice redirects back to `/invoices`. The list links to the form with «Neue Rechnung».
- A member without editor rights sees `MemberCompanyView` on `/company`; the API keeps
  enforcing the admin role. Page paths live in `lib/app-routes.ts`.

**Navigation**

- `app/components/Header/nav-props.ts` resolves the role flags and company id once; `NavItems`
  renders the same entries for the sidebar and the mobile menu, so a new destination is added
  in one place. While no company exists, Dashboard/Rechnungen/Unternehmen are hidden and
  "Firma einrichten" links to `/onboarding`; the profile page shows the same call to action.
- `/profile` (`app/profile/page.tsx`) always shows the signed-in account — the route carries no
  user id, so there is no second id to match against the session. It renders the account
  details (name with an edit dialog, e-mail, organisation and localized roles, member since)
  and the password form; changing the password revokes the other sessions.
- the sidebar takes over from `lg` (1024px); below that the header keeps the brand and the
  `MobileMenu` (hamburger) — that is why the menu hides at `lg:hidden`, not `md:hidden`
- the header is a plain `div`, not a `nav`: the single navigation landmark is the sidebar
  (or the mobile menu), which keeps screen-reader landmarks unique

**Providers**

- `app/providers.tsx` — `@tanstack/react-query` `QueryClientProvider` with `staleTime: 60s`

---

## C) Auth & Security (better-auth)

### 1) Server configuration

**File:** `lib/auth.ts`

Key points:

- `betterAuth({ database: prismaAdapter(prisma, { provider: "postgresql" }) })`
- `emailAndPassword.enabled = true`
- `requireEmailVerification = true`
- Reset password email:
  - checks the `url` for `welcome=true`
  - switches subject/text (welcome vs reset)
  - sends through `sendAuthorizationEmail(...)` (`utils/authorization-email.ts`)

**Email verification**

- `emailVerification.sendVerificationEmail(...)` -> `sendAuthorizationEmail(...)`

### 2) Per-user hooks (security invariants)

**`databaseHooks.user.*`**

- `user.create.before`:
  - if the user count is 0 -> assigns `role: GlobalRole.superadmin`
- `user.update.before`:
  - if the target user has a protected role (`GLOBAL_PROTECTED_ROLES`) -> throws
    `APIError("FORBIDDEN", { message: "This protected account cannot be modified." })`
- `user.delete.before`:
  - same rule for delete -> `APIError("FORBIDDEN", ...)`

### 3) ACL / roles

**File:** `lib/permissions.ts`

- `ac = createAccessControl(statement)`
- roles:
  - `superadmin` and `admin` — with `adminAc.statements`
  - `user` — no permissions (`user: []`, `session: []`)

Roles/permissions are used in:

- `adminPlugin(...)` in `lib/auth.ts`
- `adminClient(...)` in `lib/auth-client.ts`

### 4) Client-side auth layer

**File:** `lib/auth-client.ts`

- `createAuthClient({ baseURL: NEXT_PUBLIC_BASE_URL || "http://localhost:3000", plugins: [adminClient(...)] })`
- Exports:
  - `signIn/signUp/signOut`
  - `useSession`
  - `requestPasswordReset`, `resetPassword`
  - `sendVerificationEmail`
  - `changePassword/changeEmail`
  - `admin`

---

## D) Auth UI flows (pages + components)

### Verify email

- `app/(auth)/verify-email/page.tsx` (server)
  - `auth.api.getSession({ headers })`
  - reads `searchParams.email`
  - if a `session` already exists OR the email is invalid -> `redirect("/")`

### Forgot password

- `app/(auth)/forgot-password/components/ForgotPasswordForm.tsx` (client)
  - email field + zod validation
  - `requestPasswordReset({ email, redirectTo })`
  - `redirectTo`: `/reset-password` + `?inviteToken=...` when a `token` is present in the query
  - onSuccess -> `/forgot-password-email-sent?email=...`

- `app/(auth)/forgot-password-email-sent/page.tsx` (server)
  - checks session + email validity
  - renders "sent / check spam / close window"

### Reset password

- `app/(auth)/reset-password/components/ResetPasswordForm.tsx` (client)
  - `token` is required: `const token = searchParams.get("token")`
    - missing token -> `redirect("/")`
  - `inviteToken` affects the redirect after a successful reset:
    - `inviteToken` present -> `/organization/invite?token=...`
    - otherwise -> `/sign-in`
  - `welcome=true` in the search params affects texts/subject/toast
  - submit -> `resetPassword({ newPassword, token }, callbacks)`

### Refresh email verification (resend)

- `app/(auth)/refresh-email-verification/components/RefreshVerificationForm.tsx` (client)
  - email form + validation
  - `sendVerificationEmail({ email, callbackURL })`
    - if `token` is present -> `callbackURL=/organization/invite?token=${token}`
    - otherwise -> `/`
  - onSuccess -> `toast.success` and `router.push("/verify-email")`

---

## E) Organization / Invites (what to check when changing things)

**Entry points to keep in mind:**

- `app/organization/invite/page.tsx`
- auth -> invite wiring:
  - reset password: if `inviteToken` is present -> redirect to invite
  - refresh verification: if `token` is present -> `callbackURL=/organization/invite?token=...`

**Approach when making changes:**

- if you change the parameters of a link inside an email (callbackURL/redirectTo), always check:
  - `ForgotPasswordForm` (inviteToken)
  - `ResetPasswordForm` (inviteToken routing)
  - `RefreshVerificationForm` (callbackURL token)

---

## F) Data layer (Prisma) and domain concepts

**File:** `prisma/schema.prisma`

- source of truth for the models
- migrations live in `prisma/migrations/*`

**Where data access happens:**

- `lib/prisma-client.ts` — creates the prisma client
- `lib/customer.ts` — finds or creates the `Customer` for an invoice address
- `lib/money.ts` — converts the `numeric` money columns to numbers and rounds sums
- `lib/auth.ts` — uses `prisma.user.count()` and `findUnique({ role: true })`

**Customer master data:**

- `Customer` holds one row per address and company; `Invoice` keeps its own copy
  of the address as an immutable snapshot and links to the row via `customerId`
- identity is `(companyId, normalizedKey)`, where `normalizedKey` is the md5 built
  in `lib/customer-key.ts`; the backfill migration
  (`prisma/migrations/*_add_customer_table`) computes the same hash in SQL, so a
  change to the normalization has to change both sides
- numbers come from `company.lastCustomerNumber` (same pattern as
  `lastInvoiceNumber`), never from scanning the invoices of a company
- `DELETE /api/invoices/last` locks the company row, finds the last invoice by the counter suffix
  (`INV-<year>-<counter>`), re-checks its guards under a row lock on the invoice and decrements the
  counter conditionally — a stale click or a concurrent creation answers 409 instead of corrupting the
  counter; `POST /api/invoices` lifts the counter past a collided number and retries once (P2002)
- dispatch paths (`send-invoice`, `send-reminder`, `dispatch`, `pdf-invoice`) run under
  `withInvoiceDispatchLock` (`lib/dispatch-lock.ts`): a transaction-scoped Postgres advisory lock per
  invoice plus a share lock on its row, so two clicks or an email racing a print cannot mail or archive
  the same document twice (the loser gets 409)

**Growth and maintenance:**

- `GET /api/organization/logs` is cursor-paginated (`?cursor=…&pageSize=…`,
  max 100) and walks the `(organizationId, createdAt desc)` index; the admin UI
  appends one page at a time
- `POST /api/maintenance/cleanup` deletes expired `session` rows (30 days after
  expiry) and `verification` tokens (7 days after expiry). It is disabled until
  `CRON_SECRET` is set and expects `Authorization: Bearer $CRON_SECRET`; wire it
  to a scheduler, e.g. `curl -X POST -H "Authorization: Bearer $CRON_SECRET"
  https://<host>/api/maintenance/cleanup`
- `activity_log` is an audit trail and is never pruned automatically

**Money:**

- `Item.unitPrice` (`Decimal(12,2)`) and every tax rate (`Decimal(5,2)`) are
  `numeric` columns; floats are only used inside the app after an explicit
  conversion
- Prisma hands out `Decimal`, so `toAmount` / `toRate` in `lib/money.ts` convert
  at the boundary — API responses, PDF data and sums — and `roundAmount` keeps
  totals at two decimals
- new raw SQL over these columns gets `Decimal` (or a string) back, not a number
- `lib/invoice-totals.ts` is the single source for net, VAT per rate and gross;
  the PDF renderer and the HTML invoice preview both use it, so the two views
  cannot drift apart

**Delivery channel (email vs. print):**

Three different things are easy to conflate:

- `Invoice.deliveryMethod` — the channel planned when the invoice was created (`EMAIL` when
  `organization.mailjet.isEnabled` is true, `POST` otherwise). Immutable, and it describes intent, not
  what actually happened.
- **Actual dispatch** — whether and how the document left the house. It needs its own fields
  (`dispatchedAt`, `dispatchChannel`) because `invoiceSentAt` is overwritten on every email send and
  therefore cannot express "first dispatch".
- **Email capability right now** — a `mailjet` row exists, `isEnabled` is true and both keys are set.
  This is organization state that can change at any time, so it is evaluated per request and never
  cached on the invoice.

Effective channel of an undispatched invoice:

| planned | email usable | customer email | dispatch path                     |
| ------- | ------------ | -------------- | --------------------------------- |
| `EMAIL` | yes          | yes            | email; first send freezes         |
| `EMAIL` | no           | –              | print; first PDF download freezes |
| `EMAIL` | yes          | no             | print; first PDF download freezes |
| `POST`  | –            | –              | print; first PDF download freezes |

- `pdf-invoice` stamps `invoiceSentAt` only when `deliveryMethod === "POST"` today; it has to use the
  effective channel instead. While email is usable, a PDF download stays a preview without a dispatch
  stamp, so checking the layout before sending is still possible.
- Printing must stay side-effect free in that state, so a deliberately posted `EMAIL` invoice needs an
  explicit action: "Per Post versenden (PDF)" renders the document, archives it, sets `dispatchedAt` and
  `dispatchChannel = POST`, and returns the file in the same response. Producing the document and
  claiming the dispatch are deliberately one step: a record that says the invoice went out must not
  exist without the file that went out, and `invoiceSentAt` (written here) starts the reminder clock.
  Without the explicit action a posted invoice would stay "undispatched" and could later be emailed as
  well — a double delivery. The action logs `UPDATE` plus `DOWNLOAD` so the audit trail shows both the
  status change and the bytes (`X-Document-Sha256` header, same hash as the archive row).
- Disabling email or deleting the Mailjet config never rewrites existing invoices. `deliveryMethod`
  stays, the effective channel becomes print, and the invoice can still be dispatched. Once
  `dispatchedAt` is set, the channel is history and is not recomputed — a later print is a copy of the
  frozen document.
- `send-invoice` and `send-reminder` re-check capability server-side and answer `409` with a dedicated
  `apiErrors` key when email is unavailable; today `sendOrganizationEmail` throws
  "Mailversand ist deaktiviert" / "Keine Mailversand-Einstellungen gefunden" and the route returns a
  `500`.
- `GET /api/organization/config/mail/status` returns `canSendEmail: isEnabled` and ignores missing
  keys, and the list UI derives its email action from `inv.deliveryMethod === "EMAIL"`, so both offer an
  action that cannot work. Both have to use the effective capability plus `customerEmail`.
- The mail settings UI should warn before disabling email or deleting the config while undispatched
  `EMAIL` invoices exist, and say how many.
- `sendOrganizationEmail` loads the user's **first** membership instead of the organization that owns
  the invoice. With two organizations this sends with the wrong config or none — pass the organization
  id explicitly.

Model and migration (implemented in `20261206171500_add_dispatch_and_archive`):

- `dispatchedAt DateTime?` and `dispatchChannel DeliveryMethod?` — the enum only has `EMAIL` and `POST`,
  where `POST` is the print path; backfilled from `invoiceSentAt` (best effort — for email invoices that
  value is the last send, not the first)
- `invoiceSentAt` is still written for the readers above until they move to `dispatchedAt`, then the
  column is dropped
- tests: one case per row of the table above, a disabled-email invoice that freezes on print with
  `dispatchChannel = POST`, an email-capable invoice that does not freeze on download, the manual
  "Per Post versenden" path, and the `409` when sending is attempted while email is unavailable

**Document archive (frozen PDFs):** implemented as `document_archive`.

One table for every document that leaves the house — invoices, storno documents and each reminder level:

```prisma
enum ArchivedDocument {
  INVOICE
  STORNO
  REMINDER_1
  REMINDER_2
  REMINDER_3
}

model DocumentArchive {
  id           String           @id @default(cuid())
  invoiceId    String
  invoice      Invoice          @relation(fields: [invoiceId], references: [id])
  documentType ArchivedDocument
  bytes        Bytes
  sha256       String
  createdAt    DateTime         @default(now())

  @@unique([invoiceId, documentType])
}
```

- `Invoice` gains the back-relation `archives DocumentArchive[]`; the unique key doubles as the lookup
  index, so a download resolves the row with one query.
- Write path: generate the PDF, compute `sha256`, insert the archive row in the same transaction as
  `dispatchedAt` / `dispatchChannel` (for reminders: together with the reminder timestamp), and put the
  hash into `ActivityLog.metadata`.
- Read path: once a row exists, downloads and email attachments use the stored bytes verbatim — the
  renderer does not run. Before the first dispatch there is no row, and the PDF is a preview.
- The unique key prevents overwriting a frozen document; rows are never updated or deleted. Retention:
  invoices and storno 8 years, reminders 6 years (§257 Abs. 4 HGB).
- When e-invoicing lands, the archived bytes **become** the hybrid PDF/A-3 — one document, one `sha256`.
  Producing a second artifact per invoice would give one invoice two originals. See
  [e-invoicing.md](e-invoicing.md) §5.
- Bytes live in their own table on purpose: Prisma selects every column, so a `bytea` column on `Invoice`
  would be pulled into every list query. Postgres TOASTs `bytea` above ~2 KB, so metadata queries stay
  fast and only a download pays for the bytes.
- A `Bytes` column is fine at this scale: 30–150 KB per document, roughly 1 GB per 10 000 invoices. If the
  archive ever outgrows the database, move the bytes to object storage and keep `storageKey` + `sha256`
  on the row — the read path only changes where the bytes come from.
- Yearly export belongs to the retention story, not to reporting: `GET /api/archive/export?year=YYYY`
  (planned) streams a ZIP of that year's archived PDFs plus a CSV manifest (number, document type, issue
  date, `sha256`). It is the evidence pack for an audit and the escape hatch if the app is replaced.
- Tests: exactly one row per document type, archive bytes win over the live renderer, the hash of the
  served file matches `sha256`, a second dispatch attempt does not overwrite the row, and the yearly ZIP
  contains every archived document of that year.

**Email templates (`lib/email-templates/`):** implemented in `20261228183000_add_email_templates`.

- `EmailTemplate` (table `email_template`) stores only an organization's own copies: `(organizationId, name)`
  unique, `kind` (`INVOICE` | `STORNO` | `REMINDER_1` | `REMINDER_2` | `REMINDER_3`), `subject`, `bodyHtml`.
  The ready-made templates live in code (`lib/email-templates/system.ts`, ids `system:<KIND>`) and are
  never written to the database, so the migration is purely additive and has no backfill.
- The send dialog (`app/components/InvoicesListSection/components/SendEmailModal.tsx`) picks the kind from
  the document and the dunning level (`getEmailTemplateKind`), renders the chosen template into the form
  and posts `to` / `subject` / `html`. `send-invoice` serves invoices and storno documents alike; the
  dialog selects `INVOICE` or `STORNO` by `documentType`, reminder levels map `1/2/3 → REMINDER_1/2/3`.
  The server no longer builds a subject from the invoice number — `subject` and `html` are required.
- Tokens (`{{customerName}}`, `{{orgName}}`, `{{invoiceNumber}}`, `{{invoiceDate}}`, `{{amount}}`,
  `{{dueDate}}`, `{{originalInvoiceNumber}}`, `{{today}}`) are the single vocabulary in
  `lib/email-templates/types.ts`; `renderEmailHtml` escapes values, `renderEmailSubject` flattens
  newlines, and `unknownEmailTokens` lets `emailTemplateInputSchema` reject typos on save. Dates and totals
  use the same sources as the documents (`lib/document-terms.ts`, `computeInvoiceTotals`; `GET /api/invoices`
  ships `total` for the list dialog, computed exactly like the PDF).
- `prepareEmailForSend` (`lib/email-templates/prepare-email.ts`) is the only way HTML reaches Mailjet:
  `sanitizeEmailHtml` whitelists tags, attributes and styles (`sanitize-html`, no `javascript:`; it is
  server-only — `lib/email-templates/index.ts` deliberately does not re-export it), `wrapEmailHtml` puts
  the fragment into the shared shell, and `htmlToText` derives the plain-text part. Both send routes check
  the session first, then validate the body with `emailSchema` (`to`, `subject`, `html`, max 100 kB) and
  answer 400 when the sanitized body is empty.
- Default and visibility (`20261229190000_add_email_template_defaults`): `EmailTemplate.isDefault` flags
  a custom template as the default of its purpose; `EmailTemplateKindSetting.systemHidden` (unique on
  `(organizationId, kind)`) hides the built-in template in the send dialog while custom ones exist. The
  API list carries the effective state (`toEmailTemplateList`): exactly one template per kind is
  `isDefault` — a flagged custom template, otherwise the built-in one while visible, otherwise the first
  custom template — and `hidden` only while custom templates exist. The dialog orders the default first
  and drops hidden entries (`orderEmailTemplatesForKind`). `PATCH /api/organization/email-templates/preferences`
  (`{ kind, defaultTemplateId?, systemHidden? }`, admin-only) sets the default (a custom id or
  `system:<KIND>`, which also unhides the built-in) and toggles the built-in visibility; hiding it needs at
  least one custom template, and deleting or moving the last custom one of a kind resets `systemHidden`.
- CRUD: `GET/POST /api/organization/email-templates` and `PATCH/DELETE /api/organization/email-templates/[id]`
  — organization-scoped, mutations admin-only plus origin check, duplicate name → 409 (`P2002`). The admin
  UI is the `templates` tab (`EmailTemplatesManager`, `EmailTemplateEditorModal`) with the tiptap editor in
  `app/components/RichTextEditor.tsx`; the preview iframe keeps `sandbox=""`.

**better-auth schema contract:**

- the Prisma models must match what better-auth expects; otherwise it logs
  `[Better Auth]: Prisma schema mismatch` on startup and lists the missing columns
- the admin plugin needs `session.impersonatedBy`
- credential accounts keep `account.accountId`; the `providerAccountId` / `issuer`
  columns only apply to OAuth providers, which this app does not use
- the client in `app/generated/prisma/**` is generated — never edit it by hand

**Domain (structural pointers):**

- Invoices:
  - `app/api/invoices/**`
  - `GET /api/invoices/[id]` is the read-only source for the HTML preview; the
    PDF route is a `POST` with side effects (marks invoices as sent, logs the
    download), so it must not be used for previews
  - PDF:
    - `lib/pdf/**`
- Timer:
  - `context/TimerContext.tsx`
  - `app/api/timer/**` (including SSE)

---

## G) Debugging / how to debug

### 1) Auth (session/cookies)

- Auth server: `lib/auth.ts`
- Auth client: `lib/auth-client.ts`
- Getting the session in server components:
  - `auth.api.getSession({ headers: await headers() })`
- Cookie integration:
  - the `nextCookies()` plugin in `lib/auth.ts`

### 2) Redirect / callbackURL

The most common sources of bugs:

- wrong query params (`token`, `inviteToken`, `welcome`)
- wrong URLs:
  - `ForgotPasswordForm`: redirectTo `/reset-password?...`
  - `ResetPasswordForm`: redirect after reset
  - `RefreshVerificationForm`: callbackURL for resend verification

### 3) Role business rules

- "protected roles" — update/delete is blocked:
  - see `GLOBAL_PROTECTED_ROLES` and the logic in `lib/auth.ts`
- When admin/role actions fail, check:
  - whether `APIError("FORBIDDEN")` is thrown
  - how the frontend handles it (toast/messages)

### 4) Email

- Sending service: `node-mailjet` (see deps)
- Auth emails:
  - `utils/authorization-email.ts`
  - (for org) `utils/organization-email.ts`
- Invoice, storno and reminder mails are rendered from templates in the send dialog and sanitized
  server-side by `prepareEmailForSend` (`lib/email-templates/`, see §F "Email templates"); the subject
  comes from the template, not from the route.
- It helps to log the `subject/text` payload and the final URL (`callbackURL`/`redirectTo`).
