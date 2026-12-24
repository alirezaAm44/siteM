# PROGRESS — Miandar Khedmat

## Current state

| Item | Value |
|---|---|
| Current phase | **Phase 7 — Integration & QA: COMPLETE (test-gated)** |
| Approval model | Client instruction (2026-12-24): proceed Phases 2→8 sequentially, testing each phase before advancing (supersedes per-phase approval gates) |
| Next phase | Phase 8 — Security Hardening & Deployment (final phase) |
| Working branch | `arena/1380d768-sitem` |
| Runnable? | **Dev-skeleton runnable** via npm (web+api+tests) and **Docker files committed but not yet executed on a Docker host** — see PHASE_1_REPORT §E/H before claiming a Compose run |

## Completed — Phase 0 (approved)

Architecture package: 12 mandated docs + PHASE_0_REPORT, requirement numbering
(FR/NFR), stack/schema/permission/security/design/deployment/testing strategies,
11 ADRs, verified `MiandarKhedmat_Phase0.zip`. Reference mock+logo archived in
`assets/reference/`.

## Completed — Phase 1 (this phase)

- **Monorepo scaffold** (npm workspaces, Node ≥22, strict TS):
  `apps/api` (Fastify 5), `apps/web` (Next.js 15 skeleton, RTL shell, honest
  Phase-1 status page), `packages/shared` (locales + full permission catalogue
  as the Phase-2 source of truth), root `package-lock.json`.
- **Database**: complete Drizzle schema — 29 tables (identity/grants/sessions,
  media public/private, categories/series/campaigns+translations, finance with
  adjustments/documents/payment_attempts, CMS news/pages/slider/reports/settings,
  audit) — and generated migration `apps/api/drizzle/0000_init.sql` (489 lines).
  **Deviation:** Drizzle instead of Prisma — ADR-0012 (Prisma engines unreachable
  from build sandbox); flagged for client ratification at this gate.
- **Migration test on a real PostgreSQL engine**: PGlite applied the generated SQL
  to an empty DB; 10 integration tests assert FK RESTRICT, unique slugs, money>0,
  partial-unique transaction ids, grant partial-uniques + scope rule, and the
  published-requires-approval check.
- **Platform infra**: zod env config with fail-fast + no-secret-echo errors;
  pino logging with credential/PII redaction; standard error envelope + handler;
  `GET /health/live` & `/health/ready` (DB required, Redis optional, 503 with no
  internal leakage); graceful SIGTERM/SIGINT shutdown; explicit `db:migrate` CLI;
  env-guarded super-admin `db:seed` (Argon2id, idempotent, prod-refusal guard).
- **Tests**: 26/26 Vitest pass (config 6, health 4, catalogue 3, migrations 10,
  seed 3); strict typecheck green across all three packages; api `tsc` build +
  web `next build` green; live smoke runs verified (api health, 503-without-PG,
  web→api "connected"). Details: PHASE_1_REPORT §E, TESTING.md §5.
- **Docker (written, not executed in sandbox)**: multi-stage non-root Dockerfiles
  for api/web, dev `docker-compose.yml` (db/redis/api/web/nginx + migrate/seed
  profiles, healthchecks, volumes), skeleton `docker-compose.prod.yml`,
  `nginx/dev.conf`, `.dockerignore`. Dev compose YAML parse-checked.

## Incomplete / not yet built (future phases — not defects)

Everything from Phase 2 onward: login/sessions/MFA endpoints, permission
*enforcement* (catalogue exists, resolver does not), campaign/finance/CMS
business logic and admin UI, public site content pages, Playwright e2e.
Schema tables for those domains exist already (Phase-1 decision, recorded in
the Phase-1 report) but have no services/routes yet.

## Known issues & pending items

- **Docker unverified in sandbox** (no Docker/PostgreSQL server there): first
  `docker compose up --build` + `migrate` profile run on a Docker-capable host
  is an open Phase-1 follow-up, tracked in PHASE_1_REPORT §F/H and NEXT_STEPS.
- **ADR-0012 ratification**: Drizzle-vs-Prisma decision needs explicit client
  acceptance (or instruction to switch back) at this gate.
- OQ-01…OQ-08 remain open with Phase-0 provisional defaults (currency IRR;
  brand palette deferred to Phase 6; MFA policy needed by Phase 2; VPS/domain
  by Phase 8; MT/payment vendors by their phases).
- `campaigns.target_minor` has no DB default (drizzle-kit cannot serialise
  bigint defaults — discovered during generation); Phase-3 services must
  always supply it. Noted in schema comment.
- PGlite is PostgreSQL-in-WASM used because no PG server exists in the sandbox;
  migration SQL is engine-identical for PG16, but a native-PG16 run remains the
  Compose follow-up above.

## Test status

Phase 1: **26/26 automated tests pass** + typecheck + both production builds +
live smoke checks — all actually executed (see TESTING.md §5 for the per-suite
table and the two NOT-EXECUTED items: Docker Compose run, Prisma anything).

## Continuity note for a future session/model

Read: PROJECT_MASTER → DECISIONS (incl. ADR-0012) → PROGRESS → NEXT_STEPS →
the phase report for the phase you'll touch. Schema sources of truth:
`apps/api/src/db/schema/*` + `apps/api/drizzle/*_init.sql`. Do not restart
Phase 0/1; do not start Phase 2 without recorded Phase-1 approval.


## Completed — Phases 2–7 (condensed; full detail in docs/PHASE_<n>_REPORT.md)

- **Phase 2 — AuthN/AuthZ (47/47 tests):** Argon2id, throttled login, revocable
  sessions, CSRF, TOTP MFA + recovery codes, password reset, granular
  resource×action×scope grant engine with cannot-grant-beyond-own, scoped dashboard.
- **Phase 3 — Campaigns (60/60):** categories/series/campaigns CRUD + translations
  (manual locks, MT interface), media linking, public APIs with confirmed-only totals.
- **Phase 4 — Finance (79/79):** public pending donations (idempotent), manual
  donations, payment-provider interface + idempotent callbacks, maker-checker
  expenses, adjustments/reversals, financial file, private documents, scoped
  CSV/XLSX/PDF exports, aggregates, saved filters. Migration 0002.
- **Phase 5 — CMS (90/90):** news/pages lifecycle + scheduled-publishing promoter,
  slider, public-report maker-checker, settings, contact messages, audit viewer,
  media library with variant streaming. Migration 0003 (31 tables). TipTap admin.
- **Phase 6 — Public site (93/93 + live smoke):** fa/ar/en routing with per-locale
  dir/lang, homepage slider/ticker/stats/category rows, campaign search/detail,
  honest donation widget, news/reports/pages/contact. Mock-faithful design tokens.
- **Phase 7 — Integration & QA (99/99):** cross-module journey test, backup/restore
  scripts + drill procedure, config-coherence audit, structural a11y/responsive
  checks, sandbox perf sanity. Docker/PostgreSQL-native/browser verification
  remains explicitly pending for Phase 8 (no such tooling in the sandbox).

Standing non-blocking client items: ADR-0012 ratification (Q1), OQ-05 MFA policy
(Q3), OQ-01 IRR default confirmation (Q4), OQ-02 brand palette (Q2, Phase 6 note).
