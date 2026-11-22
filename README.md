## 🧾 Rechnung App (Next.js 16)

A modern Next.js 16 application for creating professional PDF invoices compliant with German tax law (DE).

The application is designed with data privacy (Datenschutz) and local-first development in mind, while being fully extensible towards a secure multi-user web application.

**Documentation:** [agent guide](AGENTS.md) · [architecture](docs/architecture.md) · [product & design](docs/product.md)

## ⚙️ Environment

All variables live in [`env.example`](env.example) — it is the single source of truth:

```bash
cp env.example .env
```

| Group       | Variables                                                       | Notes                                              |
| ----------- | --------------------------------------------------------------- | -------------------------------------------------- |
| Database    | `DATABASE_URL`, `DB_ENCRYPTION_KEY`                             | the default URL matches `docker-compose.yml`       |
| Auth        | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_BASE_URL` | generate the secret with `openssl rand -base64 32` |
| Email       | `MAILJET_API_KEY`, `MAILJET_API_SECRET`, `EMAIL_FROM`           | Mailjet account required                           |
| Realtime    | `ABLY_API_KEY`                                                  | Ably powers live notifications                     |
| App         | `APP_URL`, `PORT`                                               | used in emails and redirects                       |
| Maintenance | `CRON_SECRET` (optional)                                        | enables `POST /api/maintenance/cleanup`            |

Never commit `.env` — it is covered by `.gitignore`.

## ✨ Key Features

### 🏢 Organization & Company Management

- Users belong to exactly one organization

- Each organization owns one company profile

- Store complete company information:

- Legal form

- Tax numbers (Steuernummer, USt-ID)

- Contact and bank details

### Dynamic validation:

- Handelsregister number required depending on legal form

## 🧑‍🤝‍🧑 User Management & Invitations

- User registration

- Global admin role

- Organization admin role

- Email-based authentication

- Email verification required

- Organization invites via secure token links

### Session Management:

- Automatic logout after a certain period of time with modal warning

### Invite flow supports:

- Existing users

- New users (registration via invite)

- One user can only belong to one organization (by design)

### 🧾 Invoice and payment reminder(three levels) Creation

- Multiple line items per invoice

- Support for different VAT rates per item

- Automatic calculation of:
  - Net amount

  - VAT

  - Total amount

- Kleinunternehmerregelung support

- Paid / unpaid invoice status

- 👁️ Preview of a saved invoice in the browser — no PDF generated

- 📄 PDF Generation (pdf-lib)

- Fully server-side PDF generation

### 📧 Automated Email & Delivery

- **Direct PDF Delivery**: Send generated invoices to clients with a single click.
- **Three-Level Dunning System**: Automatic generation and email delivery of payment reminders (Mahnung 1, 2, and 3).
- **Transactional Integrity**: Emails are triggered only after successful PDF generation and database updates.
- **Provider**: Powered by Mailjet for high deliverability.

### Activity Logging

- Activity logging with timestamp and user information.

### Real-time Notifications

- Real-time notifications using Ably.

### Features:

- Automatic page breaks

- Footer with company data on every page

- Page numbering

- Correct VAT display

- PDF logic lives in `lib/pdf/` (`pdf.ts`, `helpers.ts`)

## 🎨 UI / UX Highlights

- Clean, minimal UI (Tailwind CSS)

- Smooth scrolling to invoice form when company exists

- Dynamic form behavior with react-hook-form

- Automatic error reset on legal form changes

- Animated UI elements via Framer Motion

- Context-aware onboarding hints for new users

## 🧰 Tech Stack

- Framework: Next.js 16 (App Router)

- Language: TypeScript

- Styling: Tailwind CSS

- Forms & Validation: react-hook-form + Zod

- Authentication: Email-based with **better-auth** lib & email verification with **Mailjet**

- PDF: pdf-lib

- ORM: Prisma

- Database: PostgreSQL (Docker)

- UI Utilities: Framer Motion

- Testing: Vitest

State / Data Fetching: TanStack Query

## 🚀 Getting Started

### 1️⃣ Clone the repository

```bash
git clone https://github.com/ilguciems/rechnung-app.git
cd rechnung-app
```

### 🐘 Option 1 — Local Development (recommended)

Run PostgreSQL only via Docker:

```bash
docker compose up -d
```

Then:

```bash
pnpm install
pnpm exec prisma generate
pnpm exec prisma migrate dev
pnpm dev
```

Open:

```bash
http://localhost:3000
```

Stop database:

```bash
docker compose down
```

Optional — Prisma Studio:

```bash
pnpm exec prisma studio
```

### 🐳 Option 2 — Full Docker Setup (App + DB)

Suitable for testing or production-like environments:

```bash
docker compose up --build
```

.env:

```bash
DATABASE_URL="postgresql://myuser:mypassword@postgres:5432/invoicedb?schema=public"
```
> Important: postgres is used as host because both services run in the same Docker network.

### 🗄 Database & Prisma

Default local DB connection

```bash
Host: localhost

Port: 5432

User: myuser

Password: mypassword

Database: invoicedb
```

Prisma Setup

```bash
DATABASE_URL="postgresql://myuser:mypassword@localhost:5432/invoicedb?schema=public"
```
```bash
pnpm exec prisma generate
pnpm exec prisma migrate dev --name init
```

Prisma schema includes:

- Users

- Organizations

- Organization members

- Company

- Invoices

- Invoice items

- Organization invites

> Keep [`env.example`](env.example) in sync whenever a new variable is introduced.

### 🔐 Authentication Notes

- Email verification is required before login

- A Mailjet account (app.mailjet.com) is required (free for up to 6 000 emails per month, sufficient for testing and small businesses).

- Invite links handle:
  - Login

  - Registration

  - Email verification

Invite tokens are validated server-side

No localStorage hacks — everything works via URLs & server validation

### 🛡 Why Local-First?

1. 🛡 Datenschutz — sensitive business data stays under your control

2. 🔐 Secure authentication & access control

3. 🧰 Full control over database & schema

4. 🌱 Easy transition to hosted SaaS later

### 🏠 Self-hosting (Docker/VPS)

#### Current implementation uses Local Bind Mounts. Ensure your Docker container has a persistent volume mounted at /app/public/assets.

### ☁️ Serverless Deployment (Vercel/Netlify)

- Warning: Local file storage will not work. To deploy on Vercel:

1. Replace the file upload logic with a cloud provider (e.g., Vercel Blob, AWS S3).

2. Update the `generateInvoicePDF` function to fetch logos via URL instead of fs.readFileSync.

3. Update `next.config.js` to allow your cloud provider's domain in images.remotePatterns.

## 🛣 Roadmap

### Planned / In Progress

- [ ] **Dashboard & Statistics**: Visual charts for revenue and outstanding payments.
- [ ] **Custom Templates**: Drag-and-drop editor for invoice layouts.
- [ ] **DATEV Export**: Export financial data for tax consultants.
- [ ] **Audit Logs**: Full history of actions for GoBD compliance.

📝 License MIT License © 2026
