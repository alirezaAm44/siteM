# TESTING — Miandar Khedmat

## 1. Strategy

Pyramid: many fast unit tests (domain logic: money math, scope-fragment builder,
translation-lock rules, Jalali/date handling) → integration tests against a **real
PostgreSQL** (ephemeral via testcontainers or the dev Compose stack; SQLite is
explicitly rejected — it would hide PG-specific constraint/races bugs) → Playwright
e2e for critical journeys. A test that was not executed is reported as *not executed*;
this file's results table is updated with real output each phase.

## 2. Mandatory suites (per phase, cumulative)

| Suite | From phase | Contents |
|---|---|---|
| DB connectivity, migration up/down on empty DB, FK restrict checks | 1 | Prisma migrate on fresh PG; seed boots; relationship delete-restrictions |
| Config validation (missing secret ⇒ fail-fast, no value leaked) | 1 | boot-failure tests |
| Health endpoints | 1 | live/ready semantics incl. DB-down readiness failure |
| AuthN: Argon2id verify, session lifecycle/revocation, lockout/throttling, reset single-use, MFA enrol/verify | 2 | incl. tampered/expired cookie cases |
| **Authorisation boundaries E1–E10** (PERMISSIONS.md) + IDOR fuzz on every `:id` route | 2, re-run 7–8 | cross-campaign reads/writes/downloads/exports/aggregates |
| Campaign CRUD, category dynamics, series stages, slug rules | 3 | incl. public-query exclusion of drafts |
| Finance: confirmed-only totals, adjustment arithmetic, reversal semantics, maker/checker, report workflow (draft→approve→publish invisibility before publish), filters/exports shape + scope | 4 | money invariants asserted in SQL terms |
| CMS: draft/schedule/publish/trash/restore, slider windows/order, sanitisation attack corpus (stored-XSS payloads), media upload abuse (disguised MIME, oversize, path traversal names) | 5 | |
| Public site: SSR content per locale, dir attributes, Jalali dates, category-row composition, donation pending-state honesty, broken-image/404 handling | 6 | visual screenshots fa/ar/en at 3 breakpoints |
| Full-workflow e2e (brief §Phase-7 example): super-admin creates scoped user → campaign → donation → expense → report → approve → public visibility; plus every negative variant | 7 | Playwright + API probes |
| Security regression: unauthenticated scan of all routes, header assertions, private-doc URL guessing, dependency audit | 8 | restore drill timed & recorded |

## 3. Fixtures & data hygiene

Tests generate their own users/campaigns/grants in transactions rolled back (or a
throwaway DB) — never committed fixtures with real-looking donor data. Phone numbers
in tests use reserved fictional patterns. Seeded demo data, if any, lives behind an
explicit dev-only seed flag and is labelled as such (and excluded from prod seeds).

## 4. Commands (to be wired in Phase 1; target shape)

```bash
pnpm test            # unit
pnpm test:integration
pnpm test:e2e
pnpm typecheck && pnpm lint
```

Exact commands are recorded here verbatim once Phase 1 lands them — Phase 0
intentionally runs **no application tests** (there is no application).

## 5. Results log

| Phase | Suite | Executed? | Result |
|---|---|---|---|
| 0 | Documentation link/structure check (`docs/*.md` referenced from README exist; no empty files) | ✅ this phase | see PHASE_0_REPORT §E |
| 0 | ZIP integrity (`unzip -t`, extract-to-temp, file count) | ✅ this phase | see PHASE_0_REPORT §E |
| 0 | Application tests | ❌ N/A — no code by design (Phase 0 gate) | — |
| 1+ | *(filled per phase with real output)* | | |

## 6. Definition of done (per feature)

Backend behaviour + permission tests + (for public features) locale/RTL checks +
docs updated (API/PERMISSIONS as applicable) + phase report lists the exact tests
run with pass/fail. UI-only "done" is prohibited by the brief and by §2 above.
