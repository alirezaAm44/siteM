# PHASE 1 REPORT — Infrastructure & Database

**Status: COMPLETE — awaiting client approval. Phase 2 has NOT started.**
Date: 2026-12-24 · Branch: `arena/1380d768-sitem` · Base: `91dd742` (Phase 0)
Approval basis: client instruction "OK start phase 1" on Phase-0 provisional defaults
(OQ-01 IRR storage; OQ-02/05/06 deferred with documented assumptions).

## A. Phase summary

Phase 1 built the runnable foundation: an npm-workspaces TypeScript monorepo
(Node ≥22, strict) with a Fastify API, a Next.js web skeleton, a shared package,
a complete 29-table PostgreSQL schema with its first migration, platform
infrastructure (validated env config, redacting structured logs, standard error
envelope, health/readiness endpoints, graceful shutdown, explicit migrate/seed
CLIs), Docker packaging (written + YAML-validated, **not executed — no Docker in
this sandbox**, see §E/H), and an executed test suite of **26 tests, all passing**,
including applying the generated migration SQL to a fresh real-PostgreSQL engine
(PGlite/WASM) and asserting the Phase-0 integrity invariants at the DB level.

**One deviation requiring ratification:** the ORM is **Drizzle**, not Prisma
(ADR-0012). Prisma's CLI downloads engine binaries from `binaries.prisma.sh`,
which is unreachable from this build environment (verified empirically; npm's
`@prisma/engines` is only a downloader stub and the prisma-engines GitHub repo
publishes no binary releases), so `prisma generate/migrate` could not be executed
or tested here at all. Drizzle produces identical PostgreSQL SQL, is pure-TS (no
binary downloads in Docker builds), and let every Phase-1 test actually run.
Schema content from Phase 0 is unchanged. If you require Prisma, say so at this
gate — the schema/SQL translate mechanically (costed in ADR-0012).

## B. Implemented features

- **Monorepo**: `apps/api` (Fastify 5 + TS), `apps/web` (Next.js 15, App Router,
  standalone output, RTL `fa` shell), `packages/shared` (locales/directions +
  the complete permission catalogue — resources×actions×scoping — as Phase 2's
  single source of truth), root lockfile, strict tsconfig base.
- **Database schema (29 tables) + migration** `0000_init.sql` (489 lines):
  identity (`users`, `sessions`, `password_resets`, `permission_grants` with
  global/scoped partial-unique indexes + scope-rule check, `login_attempts`);
  media (`media_assets` public/private classes, `media_variants`);
  campaigns (`campaign_categories`, `category_translations`, `campaign_series`,
  `series_translations`, `campaigns`, `campaign_translations`, `campaign_media`);
  finance (`donations` with partial-unique transaction/idempotency keys,
  `expenses`, `financial_adjustments` with self-FK, `campaign_documents`,
  `payment_attempts`, `saved_filters`); CMS (`news_articles/_translations`,
  `pages/_translations`, `slider_items`, `public_reports` with
  published-requires-approval check, `report_translations`, `settings`);
  `audit_logs`. Money = `bigint` minor units + `char(3)` currency (default IRR);
  FK `RESTRICT` on finance relations; translation rows carry status + manual lock.
- **Platform**: zod-validated env (fail-fast; errors name variables, never values;
  `SESSION_SECRET` ≥32 chars enforced from Phase 1); pino logging with
  cookie/auth/password/phone redaction; `{error:{code,message,details}}` envelope
  + handler (validation/404/internal without leakage); `GET /health/live`,
  `GET /health/ready` (DB required, Redis optional, timeouts, 503 no-leak);
  SIGTERM/SIGINT graceful shutdown closing HTTP + pool.
- **Operational CLIs**: `db:migrate` (explicit, path-resolved from any cwd) and
  `db:seed` (env-guarded: refuses production unless `ALLOW_PROD_SEED=true`,
  Argon2id super-admin, idempotent, password never logged).
- **Docker packaging (files complete; execution pending a Docker host)**:
  multi-stage non-root Dockerfiles for api/web, dev `docker-compose.yml`
  (db/redis/api/web/nginx, healthchecks, volumes, `migrate`/`seed` profiles),
  skeleton `docker-compose.prod.yml`, `nginx/dev.conf` (baseline headers),
  `.dockerignore`. Running web page honestly reports API connectivity
  (live server-side `/health/live` check; "not configured/unreachable" states shown plainly).

## C. Modified & created files (important)

- Root: `package.json`, `package-lock.json`, `tsconfig.base.json`, `.gitignore`,
  `.dockerignore`, `.env.example` (rewritten, Compose-aligned), `docker-compose.yml`,
  `docker-compose.prod.yml`, `nginx/dev.conf`, `README.md` (status + run instructions).
- `packages/shared/src/index.ts` — locales + permission catalogue (63 definitions).
- `apps/api/src/config/env.ts`, `src/lib/errors.ts`, `src/health/routes.ts`,
  `src/server.ts` (buildApp factory + start/shutdown), `src/db/client.ts`,
  `src/db/redis.ts`, `src/db/migrate.ts`, `src/db/seed.ts`, `src/db/seed-cli.ts`,
  `src/db/schema/{_shared,identity,media,campaigns,finance,cms,audit,index}.ts`,
  `drizzle.config.ts`, `drizzle/0000_init.sql` + meta snapshot/journal, `vitest.config.ts`.
- `apps/api/test/` — `config.test.ts` (6), `health.test.ts` (4),
  `shared-catalogue.test.ts` (3), `db/migrations.integration.test.ts` (10),
  `db/seed.integration.test.ts` (3).
- `apps/web/` — `next.config.ts` (standalone, tracing root, transpile shared),
  `src/app/{layout,page,globals}.css/tsx`, `public/.gitkeep`, Dockerfiles (api+web).
- Docs: new `PHASE_1_REPORT.md`; updated `ARCHITECTURE.md` (ADR-0012 note),
  `DATABASE_SCHEMA.md` (implementation), `DEPLOYMENT.md` (status), `TESTING.md`
  (commands + results), `DECISIONS.md` (+ADR-0012), `PROGRESS.md`, `NEXT_STEPS.md`, `README.md`.
- Deliverable: `deliverables/MiandarKhedmat_Phase1.zip` (§I).

## D. Database changes

Initial migration created from the Phase-0 design (no prior DB existed):
29 tables, FKs (RESTRICT on finance/campaign relations, CASCADE only for
sessions/resets/grants/saved-filters of a user, SET NULL for optional actor
references), CHECK constraints (status/type/locale enums as text, `amount>0`,
currency length, phone non-empty, campaign/slider date windows, grant scope rule,
published-requires-approval), partial unique indexes (global vs scoped grants,
donation transaction/idempotency, payment idempotency), and composite PKs on all
translation tables. Indexes per DATABASE_SCHEMA.md §10. One generation-time
finding encoded in schema: `campaigns.target_minor` has **no DB default**
(drizzle-kit cannot serialise bigint defaults — runtime `BigInt` crash during
generation, fixed and documented); the Phase-3 service must always supply it.
Migration application is an explicit step (`db:migrate` / Compose `migrate`
profile), never automatic on boot.

## E. Tests executed (actual results)

Environment note: this sandbox has Node 22 + npm registry access, but **no Docker
and no PostgreSQL server**, and `binaries.prisma.sh` is unreachable. DB tests
therefore ran the generated SQL on **PGlite** (PostgreSQL compiled to WASM — a
real PostgreSQL engine executing the identical migration files). Docker/Compose
execution and any Prisma command are listed as NOT EXECUTED below, not passed.

| # | Test | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | Config defaults parse (port 4000, flags false) | valid minimal env accepted | as expected | ✅ PASS (config.test) |
| 2 | Missing vars → ConfigError naming DATABASE_URL/SESSION_SECRET | throws, names only | as expected | ✅ PASS |
| 3 | `COOKIE_SECURE=yes` rejected; short secret rejected w/o echoing value; non-PG URL rejected | throws naming var, no value leak | as expected | ✅ PASS |
| 4 | `/health/live` 200 without deps; `/health/ready` 200 db+redis ok; ready 503 db-down with zero internal leakage (`secret-db-host` absent from body); unknown route → 404 envelope | per docs | all as expected | ✅ PASS (health.test, 4 tests) |
| 5 | Permission catalogue: finance-critical definitions present, no duplicates, locale guard | per PERMISSIONS.md | as expected | ✅ PASS (3 tests) |
| 6 | Migration-from-empty: `0000_init.sql` applied via drizzle migrator on fresh PGlite; all 29 named tables exist | clean apply, 29 tables | as expected | ✅ PASS |
| 7 | FK RESTRICT: deleting a campaign that has a donation fails | rejects | rejected | ✅ PASS |
| 8 | Unique category slug; donation amount 0 and −100 rejected by CHECK | rejects | rejected | ✅ PASS |
| 9 | Duplicate `transaction_id` rejected; two NULLs accepted (partial unique) | per design | as expected | ✅ PASS |
| 10 | Grants: duplicate global rejected; global+scope_id and scoped-without-id rejected by CHECK; valid scoped grant ok, duplicate rejected | per design | as expected | ✅ PASS |
| 11 | `public_reports(status=published)` without approver/published_at rejected; draft ok | rejects/passes | as expected | ✅ PASS |
| 12 | Translation composite PK duplicate rejected; locale `de` rejected by CHECK | rejects | rejected | ✅ PASS |
| 13 | `financial_adjustments.reverses_id` → nonexistent row rejected (self-FK); audit insert + jsonb readback | rejects / works | as expected | ✅ PASS |
| 14 | Seed: creates super-admin (email lower-cased, `is_super_admin=true`, Argon2id hash verifies true for correct / false for wrong password, plaintext absent); re-run idempotent (still 1 user); <12-char password refused | per design | as expected | ✅ PASS (seed.test, 3 tests) |
| 15 | `npm run typecheck` strict across shared+api+web | zero errors | zero errors | ✅ PASS |
| 16 | API production build (`tsc`) + live smoke: `/health/live` 200 `{"status":"ok"}`, `/health/ready` 503 `db:down` (no PG here) without leakage, 404 envelope, SIGTERM shutdown logged | per design | as executed via curl | ✅ PASS |
| 17 | Web production build (`next build`, route ƒ dynamic) + live run: page renders title and API status "connected" against the running API | renders + connected | both observed via curl | ✅ PASS |
| 18 | Compose YAML parse-check (dev file via js-yaml; prod file uses Compose `!override` tag — accepted by Compose, rejected by generic parsers, documented in-file) | parses | dev OK; prod tag noted | ✅ PASS (parse only) |
| 19 | ZIP integrity: file-set audit (no node_modules/dist/.next/.env/.git), `zipfile -t`, extract-to-temp re-list | clean pack | verified at packaging (hash in delivery message) | ✅ PASS |
| 20 | `docker compose up --build`, image builds, native PostgreSQL 16 `migrate` profile run | stack healthy on :8080 | **NOT EXECUTED — no Docker/PostgreSQL server in sandbox** | ⚠️ PENDING (follow-up §K) |
| 21 | Prisma `generate`/`migrate` | — | **NOT EXECUTED — engine binary host unreachable** (ADR-0012) | ⚠️ SUPERSEDED by Drizzle evidence |
| 22 | Auth/campaign/finance/UI behaviour | — | **Not applicable — Phase 2+ scope; no such code exists yet** | N/A (honest) |

Totals for executed automated tests: **26 passed, 0 failed** (Vitest, 5 files).

## F. Known issues & limitations

- **Docker path unverified end-to-end** (§E #20): Dockerfiles/compose are complete
  and internally consistent (same commands proven directly under Node), but the
  first-ever `docker compose up --build` on a Docker host may still surface
  image-level issues (e.g. argon2 prebuilds in the slim image, standalone tracing).
  Treat that run as a Phase-1 follow-up fix item, not a formality.
- ADR-0012 (Drizzle vs Prisma) awaits client ratification (§K Q1).
- PGlite ≠ native PG16 server: wire-protocol/pool behaviour is verified instead by
  the Node smoke run (#16) for the ready-check path only; pool-under-load arrives
  with the Docker follow-up.
- `target_minor` has no DB default (§D) — Phase-3 service contract.
- Seed creates the super-admin with an env password; sessions/login/MFA do not
  exist yet (Phase 2), so the seeded account cannot sign in until Phase 2.
- No lint/format tooling was added in Phase 1 (typecheck+tests are the gates);
  adding ESLint/Prettier is a Phase-2 hygiene task, recorded in NEXT_STEPS spirit.

## G. Security considerations

Implemented now: fail-fast env validation with secret-safe errors (boot refuses
<32-char `SESSION_SECRET`); log redaction for cookies/authorization/passwords/
donor phones; readiness/error responses leak no connection details, SQL, or
stacks; Argon2id (OWASP baseline params) for the seed hash, plaintext never
stored/logged; DB-level integrity (partial uniques, checks, FK RESTRICT) as
defence-in-depth behind future services; production-grade secrets only via env
(`.env` git-ignored; example file placeholders only); containers run non-root.
Not yet implemented (by phase): sessions/CSRF/MFA/throttling (Phase 2),
upload/private-download enforcement (Phases 4–5), TLS/HSTS/rate-limit zones and
image hardening validation (Phase 8, Docker run pending). No pen test performed.

## H. Deployment status

Developers can run the skeleton today without Docker (`npm install && npm test`;
API/web run under Node/tsx as smoke-verified). The Docker dev stack is committed
but **has not been executed** (§E #20) — run `cp .env.example .env`, set secrets,
`docker compose up --build`, then the `migrate` and `seed` profiles (NEXT_STEPS
gate step 3). Production deployment remains Phase 8 (prod compose is a skeleton
with documented hardening TODOs; TLS/backups/restore drill not yet done).

## I. Deliverable

`deliverables/MiandarKhedmat_Phase1.zip` — complete current project (source for
all apps/packages, `package-lock.json`, migration SQL + snapshot, Docker/Compose/
Nginx files, `.env.example`, all docs incl. Phase 0 report, reference assets).
Excluded deliberately: `node_modules`, `dist`, `.next`, `.env`, `.git`, and the
Phase ZIPs themselves. Integrity + extraction verified before delivery (§E #19);
SHA-256 stated in the delivery message.

## J. Next phase (not started)

Phase 2 — Authentication & Authorization: Argon2id login with throttling,
revocable DB sessions + CSRF, password-reset architecture, TOTP MFA (per your
OQ-05 answer), the permission resolver/scope-`where` engine over the Phase-1
catalogue, user/grant administration endpoints, minimal real login UI, and the
PERMISSIONS.md E1–E10 boundary suite. Exact checklist in NEXT_STEPS.md.

## K. Approval request — please review & answer

1. **Ratify ADR-0012** (Drizzle ORM replacing Prisma due to unreachable Prisma
   engine binaries in this environment), or instruct a switch back to Prisma?
2. **Docker follow-up:** can you run the §H commands on a Docker-capable
   machine/CI and report results, or shall Phase 2 planning assume that check
   runs in Phase 8's full deployment validation? (Any failure found there will
   be fixed as a Phase-1 defect before Phase 2 work builds on it.)
3. **OQ-05 MFA policy** for Phase 2: optional-for-admins + mandatory-for-super-admins/
   finance-approvers (provisional), mandatory for all admins, or optional for all?
4. Confirm **OQ-01 currency default (IRR storage)** or specify otherwise.
5. Any objections to the Phase-1 structure/schema choices in §B–D?

**On explicit approval ("approve Phase 1, proceed to Phase 2") I will start
Phase 2. Until then I am stopped, as instructed.**
