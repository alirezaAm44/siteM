# PHASE 7 REPORT — Integration & QA

**Status: COMPLETE (test-gated).** Date: 2026-12-24 · Base: `13c0c74` (Phase 6)

## A. Summary
Integration & QA pass: a single cross-module journey test proves the system's stories hold together end-to-end (public pledge → pending → verified confirmation → public totals → manual entry/adjustment → maker-checker expense → financial-file balance → news→slider → report approval→publication→public → contact→admin → audit trail). Backup/restore scripts with safety guards and a documented drill procedure are in place; configuration coherence across code/.env.example/Compose/Dockerfiles/nginx was audited; accessibility/responsive properties were structurally verified; sandbox performance was measured (labelled as such). Docs were consolidated (PROGRESS/NEXT_STEPS/TESTING/DEPLOYMENT brought current). **Not executed (no tooling in sandbox): Docker builds/`compose up`, native PostgreSQL backup round-trip, browser-based a11y audit — all carried into Phase 8 as explicit host-verification steps, never claimed as done.**

## B. Implemented features
- **E2E journey test** (`test/e2e/journey.integration.test.ts`, 6 tests): the full narrative in §A, including idempotent replay (single donation row), fake-provider double-callback counted once, self-approval blocked ≥403, approved-but-unpublished report invisible (404) then visible after publish, slider containing the published news slug, contact message reaching the admin inbox, audit log containing `donations.create_public_pending`, `donations.create_manual`, `expenses.approve`, `news.publish`, `public_reports.publish`.
- **Backup tooling** (`scripts/backup.sh`): timestamped `pg_dump -Fc` + media tarballs + manifest (host, git commit, sizes, sha256); refuses without `DATABASE_URL`/`pg_dump`; `--dry-run` prints the plan (verified). Env: `BACKUP_DIR`, `MEDIA_PUBLIC_DIR`, `MEDIA_PRIVATE_DIR`.
- **Restore tooling** (`scripts/restore.sh`): explicit `RESTORE_TARGET_URL` required, `CONFIRM_RESTORE=miandar` gate, `--clean` additionally requires `RESTORE_CLEAN=1`, secrets redacted in logs, `--dry-run` (verified; unconfirmed run correctly refused with exit 1).
- **Config-coherence audit** (code ↔ `.env.example` ↔ compose files ↔ Dockerfiles ↔ nginx): env names aligned (all code-read vars exist in the example; compose overrides `DATABASE_URL`/`REDIS_URL`/`API_INTERNAL_URL` correctly); Docker `CMD`/healthcheck paths match actual `dist` layout (`server.js`, `db/migrate.js`, `db/seed-cli.js` verified present after build, shared package `dist` copied); nginx `client_max_body_size 10m` matches the API 10 MB upload cap; web healthcheck follows the `/`→locale redirect to a 200. Phase-8 items confirmed and recorded (prod TLS server block, `NODE_ENV=production` + `COOKIE_SECURE=true` in prod override, URL-safe DB password guidance).
- **Structural a11y/responsive verification** (grep-level, no browser in sandbox): skip-link in public layout; `alt` required on all `MediaImage` usages (typed prop); progressbars carry `aria-valuenow` (card + detail); `:focus-visible` rings in CSS; 44px minimum targets (donate buttons, presets, hero arrows 48px desktop/44px mobile); slider pauses on hover/focus and honours `prefers-reduced-motion` (JS + CSS); breakpoints at 1024px/640px; logical CSS properties throughout (RTL/LTR smoke-proven in Phase 6).
- **Sandbox performance sanity** (PGlite in-process `inject`, 30 reps each — excludes network/TLS/native PG, **not** production numbers): `/public/campaigns` median 5.7ms (p95 9.0ms), `/public/stats` 4.0ms (p95 6.0ms), campaign detail 8.2ms (p95 13.9ms), `/health/live` 0.2ms. Web First Load JS 103–112 kB per route (production build output).

## C. Files
New: `test/e2e/journey.integration.test.ts`, `scripts/backup.sh`, `scripts/restore.sh`. Updated: `docs/DEPLOYMENT.md` (§5 Phase-7 tooling + drill), `docs/TESTING.md` (Phases 2–7 results log), `docs/PROGRESS.md` (current state + condensed phase history), `docs/NEXT_STEPS.md` (rewritten as Phase-8 checklist). No application code changes this phase (QA found no defects requiring code fixes; the two Phase-6 smoke defects were already fixed in Phase 6).

## D. Database changes
None.

## E. Tests executed
Journey suite 6/6 ✅ (details §B). Full suite: **99 passed, 0 failed** (12 files, 34.4s). Strict typecheck ✅. API build ✅. Web production build ✅ (all routes). Scripts: `bash -n` syntax ✅; backup `--dry-run` prints plan and exits 0 ✅; backup without `DATABASE_URL` refuses (exit 1) ✅; restore `--dry-run` ✅; restore without confirmation refuses (exit 1) ✅. **NOT executed:** real `pg_dump`/`pg_restore` (no PostgreSQL tooling in sandbox), `docker compose build/up` (no Docker), browser a11y audit (no browser) — Phase-8 host verification, recorded in NEXT_STEPS.

## F. Known issues
- The journey's payment confirmation uses the fake-provider test harness (production gateway absent in R1 by design, ADR-0006); real-gateway verification belongs to the payment-integration milestone, not this codebase's R1 scope.
- Backup/restore scripts are exercised only to guard/dry-run level here; the mandatory Phase-8 drill (with timings) is the execution gate.
- Scheduler remains in-process (single-instance assumption documented in Phase 5); Phase 8 deployment keeps R1 single-instance.

## G. Security
Phase 7 added no new attack surface: scripts refuse to guess credentials, restore is double-gated and never targets `DATABASE_URL` implicitly, logs redact the target URL password, backups are written `0600` with a printed off-host shipping reminder. The journey test re-verifies masking and maker-checker in the integrated flow. Config audit confirmed no secrets in the repo (`.env.example` placeholders only; ZIP scan clean, §I).

## H. Deployment status
Deployment *tooling* advanced (scripts + drill procedure); deployment *execution* unchanged — Docker/PostgreSQL-native verification is the first Phase-8 task on the target host.

## I. Deliverable
`deliverables/MiandarKhedmat_Phase7.zip` (verified; hash in delivery message).

## J. Next phase
Phase 8 — Security Hardening & Deployment: host verification (`compose build/up`, migrate/seed, smoke), backup/restore drill with timings, production nginx/TLS + hardened prod compose, dependency audit, final runbooks and handoff. This is the final phase of the master prompt.

## K. Approval
Proceeding per client instruction; Phase 7 gate = 99/99 green + builds green + script guards verified.
