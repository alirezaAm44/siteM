# ARCHITECTURE — Miandar Khedmat

## 1. Architectural style

**Modular monolith, two deployables, database as source of truth.**
One public/admin web app and one API app, sharing a PostgreSQL database. Modules
(campaigns, finance, cms, identity, media, i18n, payments-interface) are separated
inside the API by domain folders with strict dependency direction
(`routes → services → repositories/Prisma → PostgreSQL`); no module reaches into
another module's tables except through its service. This keeps Phase-1 VPS
operations simple while leaving clean extraction seams (e.g. payment adapter,
translation provider, export worker) if scale ever demands it.

## 2. Container view (proposed; implemented in Phases 1 & 8)

```
Browser ──HTTPS──▶ Nginx (TLS, static/security headers, reverse proxy)
                     ├─▶ web   : Next.js (SSR public site + /admin UI)      port 3000 (internal)
                     └─▶ api   : Fastify + TypeScript (REST /api/v1)        port 4000 (internal)
                                   ├─▶ PostgreSQL 16 (only writer of record)
                                   ├─▶ Redis (rate-limit counters, cache, locks; optional fallback)
                                   └─▶ Volumes: media-public/ , media-private/ (finance docs)
```

Mermaid equivalent:

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| N[Nginx]
  N --> W[web: Next.js SSR + admin]
  N --> A[api: Fastify /api/v1]
  W -->|server-side fetch, internal| A
  A --> DB[(PostgreSQL 16)]
  A --> R[(Redis)]
  A --> PV[Volume: private media]
  A --> VU[Volume: public media]
```

Rationale for two apps rather than one Next.js full-stack app: the permission,
finance and export rules are the product's core risk; a standalone API makes
server-side authorisation, integration tests with real HTTP, and future clients
(clean) without coupling them to React Server Components. The cost (one more
container, shared cookie domain config) is small on Compose.

## 3. Technology stack (proposed, pending Phase-0 approval)

| Layer | Choice | Why / alternative rejected |
|---|---|---|
| Language | TypeScript everywhere (strict) | One language for web+api; shared permission/action constants prevent drift |
| Web | Next.js 15 (App Router) + React, SSR for public pages | SEO + first-paint for public site; admin is client-heavy under `/admin` inside the same app (one less deployment than a separate SPA) |
| API | Fastify 5 + REST `/api/v1`, JSON-Schema/Zod validation at the edge | Fast, schema-first validation; rejected: NestJS (heavier magic for a small team), plain Express (weaker validation story) |
| DB | PostgreSQL 16 + Prisma ORM + migrations | Relational integrity for finance; Prisma gives typed query builder needed for scope-injected `where` clauses. Raw SQL only inside reviewed repositories |
| Cache/rate-limit | Redis 7 | Rate limiting, login throttling, translation cache. Designed so a DB-backed fallback remains possible if Redis is dropped |
| Auth | Argon2id (`argon2` pkg) + server-side sessions in PostgreSQL, `HttpOnly; Secure; SameSite=Lax` cookies | Revocable sessions (instant logout/kill) beat stateless JWT for an admin system; JWT noted as alternative, rejected for revocation complexity |
| Jobs | In-process scheduler (polling) Phase 1; Redis-backed queue only if exports/scheduled-publish load requires | Avoids premature BullMQ infra |
| Editor (admin) | TipTap (ProseMirror) → sanitised HTML stored; output re-sanitised on render | WordPress-like UX without a PHP stack; sanitisation (server-side allow-list) is the security boundary |
| Exports | `exceljs` (xlsx), CSV stream, PDF via server templates (`pdfkit`) | No headless browser in R1 (weight/RAM on VPS); revisit if report fidelity demands it |
| Charts (admin) | Server-aggregated data + lightweight client chart lib (Recharts) | Aggregates computed in SQL/Python-free TS with scope `where` injected — never in the browser |
| Styling | CSS-first design tokens + logical properties (`margin-inline-start`, `inset-inline-end`) | RTL/LTR correctness by construction; Tailwind optional — decision deferred to Phase 6 spike if it aids RTL |
| i18n | Custom locale routing `/fa /ar /en`, dictionary-driven UI strings, DB translations for content | next-intl evaluated; custom layer needed anyway for DB content + manual-lock semantics |
| Logging | Structured JSON logs (pino), request-id correlation, secret redaction | No donor PII/financial secrets in logs |
| Tests | Vitest (unit/integration), Playwright (e2e), testcontainers or Compose-provided ephemeral PG | See TESTING.md |
| Deploy | Docker (multi-stage, non-root), Compose, Nginx, Let's Encrypt via Certbot on host | Single-VPS portability per brief; Kubernetes explicitly out of scope |

Exact versions are pinned in Phase 1 lockfiles; this table fixes *choices*, not patch versions.

> **Phase 1 implementation note:** the DB row above was implemented as **Drizzle ORM** instead of Prisma — see ADR-0012 (Prisma engine binaries unreachable from the build environment; deviation flagged for client ratification at the Phase-1 gate). All other rows stand. Exact versions are pinned in `package-lock.json`.

## 4. Module map (API)

```
apps/api/src
  config/        env validation (fail-fast), feature flags
  identity/      users, sessions, Argon2id, MFA-TOTP, password reset, login throttling
  permissions/   grant resolution, scope-where builder, guards (the security core)
  campaigns/     categories, series, campaigns, galleries
  finance/       donations, expenses, adjustments/reversals, documents, reports,
                 exports, aggregates/charts, payment-adapter interface
  cms/           news, pages, slider, public-report publishing workflow
  media/         upload pipeline, public/private storage classes, image variants
  i18n/          translation store, MT provider interface, manual-lock rules
  audit/         append-only audit log writer (used by all modules)
  platform/      health/readiness, scheduler (scheduled publish, session GC), errors
apps/web         public site (SSR) + admin UI (PERMISSIONS-filtered menus = UX only)
packages/shared  action/resource enums, DTO types shared by web+api  (Phase 1)
```

Dependency rule: `cms`/`campaigns` may call `permissions`, `audit`, `media`, `i18n`;
`finance` additionally owns the *only* code paths that mutate money. Web never
touches the DB directly.

## 5. Key flows

**Public page (SSR):** Nginx → web server component fetches `GET /api/v1/public/...`
(locale-aware, cacheable) → API applies `status=published AND published_at<=now AND locale`
filters in SQL → HTML with `dir=rtl|ltr` per locale. Unpublished/draft/internal data
does not exist in the public query at all (not merely hidden).

**Admin request:** cookie session → API loads session+user → permission resolver
returns grants → service builds scope `where` clause (§PERMISSIONS) → repository
executes with Prisma → audit entry for mutations. Deny by default: no grant ⇒ 403
(and 404-as-authorisation-choice for single-record financial reads — see SECURITY §IDOR).

**Donation (R1):** visitor submits phone (+optional name, amount, campaign) → API
validates, creates record `status=pending, source=website` → *no gateway in R1*, so
the record stays pending with an explicit "awaiting payment-module activation"
state; only a future verified server-side callback (or authorised manual entry with
bank/cash evidence) may set `confirmed`. **Display rule:** public collected totals
sum `confirmed` only.

**Manual donation:** authorised admin (scoped `donations:create`) enters bank/cash/
organisation/non-cash contribution with portal/evidence reference → `confirmed` only
with the required grants; every step audit-logged.

**Expense & report:** expense created in-scope → approver (separate grant `expenses:approve`,
maker≠checker enforced optionally as a configurable rule) approves → finance report
draft prepared from internal data → approver with `reports:approve+publish` publishes →
only then does the public API expose it.

**Scheduled publishing:** scheduler promotes due items `draft/scheduled → published`
in one transaction guarded by status check; idempotent under retries/races.

## 6. Data & integration architecture

PostgreSQL is the sole system of record (schema in DATABASE_SCHEMA.md). Redis is
disposable acceleration (rate limits, short caches) — data loss there must never
lose money or content. File storage splits at the volume level:
`media-public/` (derivatives served by Nginx/API read-only) vs `media-private/`
(financial documents; bytes only ever leave through an authorised, audited
download endpoint — never a public URL). A storage-driver interface keeps an
S3-compatible move possible without code changes in domain modules.

External integrations in R1: **none** (translations and payments are interfaces).
That is a deliberate reading of the brief ("first release must NOT connect to a
real payment gateway"), not an omission — see DECISIONS ADR-0006/0007.

## 7. Configuration & environments

12-factor style: all config via env vars, validated at boot (fail-fast, no defaults
for secrets). `.env.example` in the repo root lists every variable with safe
placeholder values. Environments: `development` (Compose on a laptop), `staging`
(optional, same Compose on the VPS under a subdomain), `production`. Migrations run
as an explicit deploy step (`prisma migrate deploy`), never auto-applied by the web process.

## 8. Observability

Health endpoints: `GET /health/live` (process up) and `/health/ready` (DB+Redis ping)
— implemented Phase 1. Structured logs with `requestId`, user-id (not PII), module,
outcome; financial audit events go to the DB audit table in the same transaction as
the mutation. No metrics stack in R1 beyond health + logs; documented upgrade path in DEPLOYMENT.md.

## 9. Risks & mitigations (architecture-level)

| Risk | Mitigation |
|---|---|
| Permission bug leaks cross-campaign finance | Single scope-builder used by all repositories; deny-by-default; mandatory boundary test suite (Phase 2/7/8) |
| Money stored/computed wrong | Integer minor units + currency; sums in SQL `SUM(bigint)`; reversal-not-delete; API never trusts client totals |
| Stored XSS via rich text | Server-side sanitise on write *and* render; strict CSP; no `dangerouslySetInnerHTML` with unsanitised data |
| RTL breakage of admin/public parity | Logical CSS properties only; visual tests in fa/ar/en Phase 6/7 |
| Auto-translation overwrites human work | `manual_locked` flag + translation versioning; MT writes only unlocked rows (DATABASE_SCHEMA §7) |
| VPS resource exhaustion by exports/PDF | Export limits, streaming CSV, timeouts, permission+ audit on every export |
| Vendor lock-in (MT/payment) | Provider interfaces with contract tests; no domain code imports a vendor SDK directly |

## 10. Evolution path

Extract `finance` exports to a worker process if P95 export time exceeds budget;
move media to S3-compatible storage; introduce a real payment adapter behind the
existing interface; split read replicas only on measured need. Each step is an ADR.
