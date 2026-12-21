# 🧾 Rechnung App

[![CI](https://github.com/ilguciems/rechnung-app/actions/workflows/tests.yml/badge.svg)](https://github.com/ilguciems/rechnung-app/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

**A self-hosted invoicing app for German small businesses.** Create legally compliant PDF invoices, issue E-Rechnung (XRechnung or hybrid ZUGFeRD), send automatic dunning letters and keep an immutable archive — without handing your bookkeeping data to a cloud provider.

Built with **Next.js 16**, **TypeScript**, **Prisma** and **PostgreSQL**; everything runs locally or on your own VPS with Docker.

## ✨ Highlights

- **German invoicing rules built in** — Kleinunternehmerregelung (§ 19 UStG), per-item VAT rates, legal-form-aware validation, ISO country codes and UN/ECE units.
- **E-Rechnung ready** — XRechnung 3.0 XML or a hybrid PDF/A-3 with embedded Factur-X-EN16931 (CII) XML. Every fixture is checked by the official **KoSIT validator** in CI.
- **Passes PDF/A-3B** — embedded fonts, sRGB output intent and full metadata; **veraPDF** verifies every generated document type in CI.
- **Issued invoices are immutable** — a correction is a separate document (a Storno), and every original is archived with a SHA-256.
- **3-level dunning** — Mahnung 1, 2 and 3 generated as PDF and delivered by email.
- **Teams & access control** — organizations, roles, invite links and mandatory email verification.
- **German UI** — next-intl-based interface, clean and accessible design.

## 🧩 Features

### Invoicing

- Multiple line items per invoice, per-item VAT rates, automatic net / VAT / gross calculation
- Kleinunternehmerregelung support (when a company does not charge VAT, stored prices are already gross)
- Legal-form-dependent validation (e.g. Handelsregister number where required)
- Customers stored with ISO 3166-1 alpha-2 countries and deduplicated by a normalized address key; sequential customer numbers
- Browser preview of saved invoices and fully server-side PDF generation (`pdf-lib`)
- Payment status, payment notes and payment methods as bookkeeping state, separate from the document
- Draft invoices can be edited in place until they are sent, then they are frozen
- Automatic page breaks, company footer on every page, page numbering, correct VAT display

### E-Invoicing & archive

- **XRechnung 3.0 XML** — `GET /api/invoices/[id]/e-invoice`, or **hybrid PDF/A-3** (ZUGFeRD / Factur-X-EN16931) with the CII XML attached
- Per-company `eInvoiceEnabled` switch, frozen into `CompanySnapshot` when a document is issued
- Dispatch formats `HYBRID` and `BOTH`; in `BOTH` mode the standalone `.xml` is extracted from the archived hybrid
- **Storno** as a separate document — also as an e-invoice
- Original archive: one document, one original, one SHA-256; preview and email attachment serve the same archived bytes
- KoSIT validator gate in CI over rendered e-invoice fixtures

### PDF/A-3B documents

- Liberation Sans embedded (SIL OFL), sRGB output intent, PDF/A-3B metadata (`markAsPdfA3`)
- Applies to invoices, stornos, dunning letters, long multi-page invoices and hybrid files
- `scripts/render-pdf-fixtures.ts` + veraPDF 3b in CI

### Teams, notifications & analytics

- Organizations owning a single company profile, multiple users per organization
- Roles: `superadmin`, `admin`, `user`; first user becomes `superadmin`
- Invite flow (existing and new users), password reset, email verification via **Mailjet**
- Activity log with timestamps and user names
- Real-time notifications via **Ably**
- Organization statistics and revenue chart (`recharts`)

### Automated email & delivery

- Send invoices as PDF attachments in one click
- Three-level dunning: automatic PDF generation + email delivery
- Transactional behaviour: email is sent only after the PDF is generated and the database is updated

## 🧰 Tech stack

| Layer      | Choice                                                                          |
| ---------- | ------------------------------------------------------------------------------- |
| Framework  | Next.js 16 (App Router), React 19, TypeScript (strict)                          |
| Styling    | Tailwind CSS 4, `motion` animations                                             |
| Forms      | react-hook-form + Zod                                                           |
| State/Data | TanStack Query, jotai                                                           |
| Auth       | better-auth (email + verification)                                              |
| Database   | PostgreSQL 18 via Prisma 7                                                      |
| PDF        | pdf-lib, embedded Liberation Sans                                               |
| E-Invoice  | `@e-invoice-eu/core` (CII/UBL, XRechnung 3.0, Factur-X/ZUGFeRD)                 |
| Email      | Mailjet                                                                         |
| Realtime   | Ably                                                                            |
| Tests / CI | Vitest, Testing Library, MSW, Playwright E2E; veraPDF and KoSIT validator gates |

## 🚀 Getting started

**Prerequisites:** Node.js 24, pnpm 11 (pinned via `packageManager`), Docker.

### 1. Clone and configure

```bash
git clone https://github.com/ilguciems/rechnung-app.git
cd rechnung-app
cp env.example .env
```

Fill in the secrets in `.env` — see [Environment](#-environment). `env.example` is the single source of truth for variables.

### 2. Option A — local development (recommended)

Start PostgreSQL from `docker-compose.yml`:

```bash
docker compose up -d postgres
```

Then install, migrate and run:

```bash
pnpm install
pnpm exec prisma generate
pnpm exec prisma migrate dev
pnpm dev
```

Open <http://localhost:3000>. The **first registered user becomes `superadmin`**.

Stop the database with `docker compose down`. Optional: `pnpm exec prisma studio`.

### 3. Option B — full Docker stack (app + DB)

```bash
docker compose up --build
```

Inside the Docker network the database host is `postgres`:

```bash
DATABASE_URL="postgresql://myuser:mypassword@postgres:5432/invoicedb?schema=public"
```

> The compose file currently wires only `DATABASE_URL` and `NODE_ENV` into the `app` service. Add the remaining required variables from `env.example` (auth secret, Mailjet, Ably, `DB_ENCRYPTION_KEY`, `APP_URL`, ...) via `env_file` or the service `environment` block.

Default local database connection: host `localhost`, port `5432`, user `myuser`, password `mypassword`, database `invoicedb`.

## 🔑 Environment

All variables live in [`env.example`](env.example):

| Group       | Variables                                                       | Notes                                                          |
| ----------- | --------------------------------------------------------------- | -------------------------------------------------------------- |
| Database    | `DATABASE_URL`, `DB_ENCRYPTION_KEY`                             | URL matches `docker-compose.yml`; key = `openssl rand -hex 32` |
| Auth        | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_BASE_URL` | generate the secret with `openssl rand -base64 32`             |
| Email       | `MAILJET_API_KEY`, `MAILJET_API_SECRET`, `EMAIL_FROM`           | Mailjet account required                                       |
| Realtime    | `ABLY_API_KEY`                                                  | powers live notifications                                      |
| App         | `APP_URL`, `PORT`                                               | used in emails and redirects                                   |
| Maintenance | `CRON_SECRET` (optional)                                        | enables `POST /api/maintenance/cleanup`                        |

Never commit `.env` — it is gitignored. Keep `env.example` in sync whenever a new variable is introduced.

### Authentication notes

- Email verification is required before sign-in.
- A Mailjet account is required (free tier: 6,000 emails/month — enough for testing and small businesses).
- Invite links handle sign-in, registration and email verification; tokens are validated server-side, no client-side shortcuts.

## 🐳 Docker & self-hosting

- **Persistent storage:** logo uploads are written to `public/assets` using local bind mounts. Mount a persistent volume at `/app/public/assets` (or set up a bind mount) so logos survive container restarts.
- **Migrations:** `pnpm start` runs `prisma migrate deploy` before `next start`, so a production container applies pending migrations on boot.
- **DB key rotation:** use `pnpm rotate:db-key --dry-run` first — see `scripts/rotate-db-encryption-key.ts`.
- **Serverless (Vercel/Netlify) caveat:** local file storage does not work there. You would need to:
  1. Replace file upload logic with object storage (e.g. Vercel Blob, AWS S3).
  2. Update `generateInvoicePDF` to fetch logos by URL instead of `fs.readFileSync`.
  3. Allow the storage domain in `next.config.ts` (`images.remotePatterns`).

## ☁️ Deploy on Dokploy

Tested setup: one **Application** plus one **PostgreSQL** service on the same Dokploy Docker network.

### 1. Create the database

In Dokploy: **Project → Create Service → Database → PostgreSQL**. Note the internal host name Dokploy shows (for example `<db-app-name>:5432`), the database name, user and password, and build the connection string:

```text
postgresql://<user>:<password>@<db-host>:5432/<database>
```

The app connects over Dokploy's internal Docker network — do not publish the Postgres port publicly.

### 2. Create the application

**Project → Create Service → Application → GitHub**, select `ilguciems/rechnung-app` (or your own fork, if you forked it), branch `main`.

Build settings:

| Setting       | Value                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build type    | `Dockerfile`                                                                                                                                       |
| Dockerfile    | `Dockerfile`                                                                                                                                       |
| Build context | `/`                                                                                                                                                |
| Watch paths   | `app/**`, `lib/**`, `utils/**`, `hooks/**`, `store/**`, `types/**`, `i18n/**`, `messages/**`, `public/**`, `prisma/**`, root configs, `Dockerfile` |

Pages, routes, configs and dependencies are watched, so doc-only commits (`docs/`, `README.md`) do not trigger a rebuild. `pnpm start` runs `prisma migrate deploy` before `next start`, so pending migrations apply automatically on every deploy.

### 3. Environment variables

Add these under **Environment** (keep every secret out of git):

| Variable                                              | Value / how to get                                                     |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `DATABASE_URL`                                        | `postgresql://<user>:<password>@<db-host>:5432/<database>`             |
| `DB_ENCRYPTION_KEY`                                   | `openssl rand -hex 32` — 32-byte hex key for AES-256-GCM               |
| `BETTER_AUTH_SECRET`                                  | `openssl rand -base64 32`                                              |
| `BETTER_AUTH_URL`                                     | `https://<your-domain>`                                                |
| `NEXT_PUBLIC_BASE_URL`                                | `https://<your-domain>` — **also set as a build argument** (see below) |
| `APP_URL`                                             | `https://<your-domain>`                                                |
| `PORT`                                                | `3000`                                                                 |
| `MAILJET_API_KEY`, `MAILJET_API_SECRET`, `EMAIL_FROM` | Mailjet credentials and a verified sender address                      |
| `ABLY_API_KEY`                                        | Ably key for realtime notifications                                    |

`NEXT_PUBLIC_BASE_URL` is declared as a build `ARG` in the [`Dockerfile`](Dockerfile) and is baked into the client bundle — add it to the application's **Build Args** as well as the runtime environment. `DATABASE_URL` is needed as a build arg only because the Dockerfile runs `prisma generate`; the build uses a placeholder URL there.

### 4. Domain & HTTPS

**Domains → Add Domain**: your host, container port `3000`, HTTPS enabled (Let's Encrypt). Point the DNS record at the server first.

### 5. Persistent volume for logos

**Mounts → Add Mount → Bind mount**:

- Host: `/var/lib/dokploy/<app-name>-logos` (create the directory on the server)
- Container: `/app/public/assets`

Without this mount, uploaded logos disappear on every redeploy.

### 6. Deploy

Click **Deploy** and wait for the build to finish. Open the domain and sign up — the first user becomes `superadmin`. Verify the email, fill in the company profile and upload a logo.

## 🛠 Development

| Task             | Command                                                                          |
| ---------------- | -------------------------------------------------------------------------------- |
| Dev server       | `pnpm dev` → <http://localhost:3000>                                             |
| Build            | `pnpm build`                                                                     |
| Production start | `pnpm start` (migrates, then serves)                                             |
| Tests            | `pnpm test --run` (one shot); `pnpm test` watches                                |
| E2E tests        | `pnpm test:e2e` (Playwright; needs `docker compose up -d`, owns `invoicedb_e2e`) |
| Lint / format    | `pnpm lint` / `pnpm format`                                                      |
| Typecheck        | `pnpm typecheck`                                                                 |
| Deep diagnostics | `pnpm doctor` (react-doctor score and findings)                                  |
| Prisma           | `pnpm exec prisma generate`, `migrate dev`, `studio`                             |

CI (`.github/workflows/tests.yml`) runs four gates on every push and PR:

1. **test** — Vitest suite
2. **e2e** — Playwright against the real Next server and Postgres 18
3. **pdfa** — renders PDF fixtures and validates them with veraPDF (`-f 3b`)
4. **xrechnung** — validates XRechnung fixtures and hybrid PDF XML against the official KoSIT validator

Before opening a PR, run `pnpm lint`, `pnpm typecheck` and `pnpm test --run`.

## 📚 Documentation

| Doc                                                      | Contents                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)             | Auth internals, ACL, invite flows, data layer, debugging recipes          |
| [docs/e-invoicing.md](docs/e-invoicing.md)               | E-Rechnung: engine choice, data mapping, phased plan                      |
| [docs/invoicing-rules.md](docs/invoicing-rules.md)       | German invoice rules: payment status, corrections, retention, e-invoicing |
| [docs/rechnungskorrektur.md](docs/rechnungskorrektur.md) | Rechnungskorrektur: legal frame and proposal for corrected invoices       |
| [docs/storno.md](docs/storno.md)                         | Storno documents: model, numbering, API, PDF, rollout, tests              |
| [docs/e2e.md](docs/e2e.md)                               | Playwright E2E: running, test-only switches, specs, conventions, backlog  |
| [docs/product.md](docs/product.md)                       | Users, brand, design principles, accessibility requirements               |
| [AGENTS.md](AGENTS.md)                                   | Agent guide, invariants and repository map                                |

## 🗺 Roadmap

- [ ] **Custom templates** — editor for invoice layouts
- [ ] **DATEV export** — export financial data for tax consultants
- [ ] **Audit logs** — full action history for GoBD compliance
- [ ] **Rechnungskorrektur** — a correction document for invoices that were already sent, see [docs/rechnungskorrektur.md](docs/rechnungskorrektur.md)

## 🤝 Contributing

Issues and pull requests are welcome. Please keep changes focused, follow the existing conventions (English code and docs, German UI copy in `messages/de.json`, Conventional Commits) and make sure the CI gates pass.

## 📄 License

[MIT](LICENSE) © Jev Belovs
