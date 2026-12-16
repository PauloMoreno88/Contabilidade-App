# Exactra Platform

Full-stack platform for **Exactra Contabilidade**, a Brazilian accounting firm. It turns the firm's website into a paid-traffic acquisition funnel and gives clients and staff a portal to run the monthly accounting routine.

**Live in production since November 2026** at [exactracontabilidade.com.br](https://www.exactracontabilidade.com.br/).

<p align="center">
  <img src="apps/web/public/video/plataforma/desktop/inicio.jpg" width="49%" alt="Client portal home: pending tax guides and monthly documents">
  <img src="apps/web/public/video/plataforma/desktop/guias.jpg" width="49%" alt="Tax guides page with validated payment barcode">
</p>

## What it does

**Acquisition funnel**
ad → landing page → tax regime simulator → lead capture → recommended plan → checkout → payment → onboarding

**Client portal (`/app`)**
- Monthly document checklist with direct uploads to object storage (signed URLs)
- Tax guides parsed from PDF, with check-digit validation of the payment barcode before publishing
- Plan and contract renewal, company data and access management
- Passwordless login (magic link) and email invitations

**Admin dashboard (`/admin`)**
- Contracts, customers and leads, with CSV export
- Monthly operations view, guide publishing and checklist templates
- Bulk email with per-recipient delivery status (Resend webhooks)
- Customer deactivation and deletion (storage and database cleaned in one flow)
- Two-factor authentication for staff

**Also:** SEO blog generated at build time, privacy policy and terms pages, LGPD-oriented data retention (unconverted leads are deleted after 30 days by a scheduled job).

## Architecture

```mermaid
flowchart LR
    V[Visitor / Client / Staff] --> W[apps/web<br/>Next.js static export]
    W -->|HTTP + shared zod contracts| A[apps/api<br/>NestJS]
    A --> DB[(PostgreSQL<br/>Neon via Prisma)]
    A --> S[(Cloudflare R2<br/>files)]
    A --> MP[Mercado Pago<br/>Checkout Pro]
    MP -->|verified, idempotent webhooks| A
    A --> E[Resend<br/>transactional + bulk email]
    E -->|delivery webhooks| A
```

pnpm monorepo:

| Package | Stack | Role |
|---|---|---|
| `apps/web` | Next.js 15, React 19, TypeScript, Tailwind 4, Framer Motion | Landing, simulator, checkout, client portal, admin |
| `apps/api` | NestJS, Prisma, Better Auth, Zod, Sentry | REST API, auth, payments, files, emails, scheduled jobs |
| `packages/shared` | TypeScript, Zod | The contract between front and back: schemas, DTOs, plans, simulator logic |
| `packages/emails` | React Email | Email templates (HTML + plain text) |
| `e2e` | Playwright | End-to-end flows against staging |

## Engineering highlights

- **Payments done safely.** Contracts are activated only by verified Mercado Pago webhooks, never by the browser's return page. Webhooks are idempotent (unique event table), and refunds or chargebacks cancel the contract. No card data ever touches the system.
- **Contract-first front/back split.** Every HTTP request and response is validated by the same Zod schemas from `packages/shared`, so the front could be built against mocks before the API existed.
- **Swappable providers.** Payments (`PaymentProvider`) and storage (`StorageProvider`) sit behind interfaces. Stripe was replaced by Mercado Pago without touching the domain logic.
- **Tenant isolation.** Every `/app` route resolves the company from the session; another company's file returns 404. Clients and staff are separated by role.
- **Tested at every layer.** Vitest unit tests next to the code, NestJS e2e tests with supertest and a test database, simulated Mercado Pago webhooks, and Playwright flows against staging.
- **Production readiness.** Rate limiting on public endpoints, Sentry on API and web, health checks, migrations on pre-deploy and infrastructure as code (Render Blueprints).
- **Documented decisions.** Specs live in [`docs/specs/`](docs/specs) and numbered decisions in [`docs/plano.md`](docs/plano.md) (in Portuguese).

## Running locally

Requirements: Node.js 20+ and pnpm (version pinned in `packageManager`).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # fill in the values
cp apps/web/.env.example apps/web/.env
pnpm dev                                  # web + api in parallel
```

## Tests

```bash
pnpm test                    # all unit tests + API e2e tests
pnpm --filter shared test    # simulator, barcode, CPF/CNPJ rules
pnpm --filter api test:unit
pnpm --filter api test:e2e
pnpm --filter e2e staging    # Playwright flows against staging
```

## Deployment

Hosted on Render: static site for `apps/web` and a web service for `apps/api`, with Postgres on Neon, files on Cloudflare R2 and email on Resend. Staging deploys from `feat/app-v2` and production from `master`.
