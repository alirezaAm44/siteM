# NEXT_STEPS — Miandar Khedmat

## Gate (do first)

1. Client reviews `docs/PHASE_0_REPORT.md` (A–K) and this state of docs.
2. Client answers or explicitly defers: **OQ-01** currency, **OQ-02** brand palette,
   **OQ-05** MFA policy, **OQ-06** VPS/domain/backup — these shape Phase 1 directly.
   OQ-03 (MT provider), OQ-04 (payment vendor), OQ-07 (phone rules), OQ-08 (mock
   figures) may be deferred to their phases with the provisional assumptions recorded.
3. Client gives explicit "approve Phase 0, proceed to Phase 1". **Until then: stop.**

## Phase 1 — Infrastructure & Database (exact task list, not started)

1. Confirm execution environment for Docker/PostgreSQL (see PROGRESS sandbox note):
   client machine, CI, or upgraded sandbox. Record choice as an ADR addendum.
2. Scaffold monorepo: `apps/web` (Next.js skeleton, `dir/lang` shell for fa), `apps/api`
   (Fastify TS skeleton, strict TS, pino logging with redaction), `packages/shared`
   (permission catalogue enums/types), root tooling (lint/format/typecheck scripts).
3. `docker-compose.yml` (dev) — `db` postgres:16, `redis`:7, `api`, `web`, volumes
   `pgdata/media-public/media-private`; healthchecks; non-root containers; `.env.example` aligned to real names (already drafted Phase 0).
4. Prisma schema implementing DATABASE_SCHEMA.md §§2–9 *as far as platform tables*
   (users/sessions/grants scaffolding, audit, settings, media) + full campaign/finance/CMS
   tables **may** land here as schema-only if it avoids later churn — decision recorded
   in the Phase 1 report; explicitly no business logic endpoints beyond health in Phase 1.
5. First migrations run against a fresh PG; seed command (env-guarded super-admin bootstrap, locales).
6. Config validation fail-fast tests; health/live+ready tests; DB-connectivity & FK-restrict integration tests; migration-from-empty test.
7. `nginx` dev config snippet (in-repo, clearly dev-only) proving proxy + headers.
8. Update docs (ARCHITECTURE versions pinned, TESTING results, PROGRESS, DEPLOYMENT dev section), build `MiandarKhedmat_Phase1.zip`, verify, phase report A–K, **stop for approval**.

## Standing rules for every subsequent phase

- Implement → permission/boundary tests → docs → verified ZIP → A–K report → **stop**.
- New decision ⇒ ADR. Changed requirement ⇒ PROJECT_MASTER amendment + ADR note.
- Never mark a UI-only feature done; never claim a test that didn't run.
