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
npm test             # build shared, then Vitest unit + integration (PGlite) — 26 tests Phase 1
npm run typecheck    # shared + api + web (strict)
npm run build        # shared + api (tsc) + web (next build)
npm run db:generate  # drizzle-kit: schema -> new SQL migration (apps/api)
npm run db:migrate   # apply migrations to DATABASE_URL (explicit step)
npm run db:seed      # env-guarded super-admin bootstrap (apps/api)
docker compose up --build          # full dev stack — requires Docker (not run in Phase-1 sandbox)
```

Commands above are the exact, executed Phase-1 commands (npm workspaces; pnpm not required). E2E (Playwright) arrives Phase 7.

## 5. Results log

| Phase | Suite | Executed? | Result |
|---|---|---|---|
| 0 | Documentation link/structure check (`docs/*.md` referenced from README exist; no empty files) | ✅ this phase | see PHASE_0_REPORT §E |
| 0 | ZIP integrity (`unzip -t`, extract-to-temp, file count) | ✅ this phase | see PHASE_0_REPORT §E |
| 0 | Application tests | ❌ N/A — no code by design (Phase 0 gate) | — |
| 1 | Config fail-fast (6 tests: defaults, missing vars named, secret non-echo, bool strictness) | ✅ | PASS — `test/config.test.ts` |
| 1 | Health live/ready incl. DB-down 503 with no internal leakage + 404 envelope (4 tests) | ✅ | PASS — `test/health.test.ts` (Fastify inject) |
| 1 | Permission-catalogue sanity (3 tests) | ✅ | PASS — `test/shared-catalogue.test.ts` |
| 1 | Migration-from-empty on real PostgreSQL engine (PGlite): generated `0000_init.sql` applied, 29 tables present (1 test) | ✅ | PASS — `test/db/migrations.integration.test.ts` |
| 1 | DB invariants (9 tests): FK RESTRICT with donations, unique slugs, amount>0 checks, partial-unique transaction_id, grant partial-uniques + scope rule, published-requires-approval check, translation PK/locale checks, adjustment self-FK, audit insert | ✅ | PASS — same file |
| 1 | Seed core (3 tests): Argon2id super-admin creation + verify, idempotency, weak-password refusal | ✅ | PASS — `test/db/seed.integration.test.ts` |
| 1 | `npm run typecheck` (shared+api+web, strict) | ✅ | PASS |
| 1 | API build (tsc) + live server smoke: `/health/live` 200, `/health/ready` 503 without PG, 404 envelope, SIGTERM shutdown | ✅ | PASS (manual curl run, logged) |
| 1 | Web production build (`next build`, dynamic `/`) + live web→API health check renders "connected" | ✅ | PASS (manual curl run, logged) |
| 1 | `docker compose up --build` + image builds | ❌ NOT EXECUTED — no Docker in sandbox | Files written & YAML-parsed; **must be run on a Docker-capable host** (Phase-1 follow-up / Phase 8) |
| 1 | `prisma generate/migrate` | ❌ NOT EXECUTED — Prisma engine download unreachable in sandbox (ADR-0012) | Superseded by Drizzle + PGlite evidence above | |

| 2 | Auth + permissions integration (21 tests): generic-401 parity, HttpOnly cookie, logout revoke, CSRF, throttle 429, MFA enrol/challenge/TOTP+recovery, reset single-use, disable-revokes-session, audit redaction; engine matrix E10, cannot-grant-beyond-own, dashboard scoping E2 | ✅ | PASS — `test/auth/*.integration.test.ts`; full suite then 47/47 |
| 3 | Campaigns integration (13 tests): category/series/campaign CRUD, scope isolation E1/E2/E10, publish gating 403, public draft-404 + confirmed-only totals, locale fallback, manual-lock vs machine translation, XSS sanitisation | ✅ | PASS — `test/campaigns/campaigns.integration.test.ts`; suite 60/60 |
| 4 | Finance integration (19 tests): public pending + idempotency, manual donations + masking, adjustments/reversals, expense maker-checker E6, financial-file balance, private documents E4/E5, CSV/XLSX/PDF exports, aggregates, payment-callback idempotency | ✅ | PASS — `test/finance/finance.integration.test.ts`; suite 79/79 |
| 5 | CMS integration (11 tests): media variants/privacy, news lifecycle + scheduler promotion, translation staleness vs locks, slider gating, report maker-checker + publish gates, settings public subset, contact CSRF/rate-limit, audit scoping | ✅ | PASS — `test/cms/cms.integration.test.ts`; suite 90/90 |
| 6 | Public-site API (3 tests): `q` search (drafts excluded), `featuredMediaId`/gallery `mediaId`, public stats; + live web smoke (locale routing fa/ar/en, dir/lang, localized digits/dates, donate widget, search, localized 404) | ✅ | PASS — `test/public/public-site.integration.test.ts`; suite 93/93; smoke logged in PHASE_6_REPORT §E |
| 7 | End-to-end journey (6 tests): public pledge→pending→verified callback→totals, manual+adjustment, expense maker-checker→balance, news→slider, report approve→publish→public, contact→admin, audit trail; backup/restore script guard + dry-run checks; config audit (env/compose/Dockerfile/nginx coherence); structural a11y/responsive greps; sandbox perf sanity (PGlite inject medians 4–8ms — not production numbers) | ✅ | PASS — `test/e2e/journey.integration.test.ts`; suite 99/99; details PHASE_7_REPORT §E |
| 7 | Real `pg_dump`/`pg_restore` round-trip; browser-rendered a11y audit (axe/Lighthouse); Docker Compose run | ❌ NOT EXECUTED — no PostgreSQL/Docker/browser in sandbox | Phase-8 host verification (see NEXT_STEPS) |

## 6. Definition of done (per feature)

Backend behaviour + permission tests + (for public features) locale/RTL checks +
docs updated (API/PERMISSIONS as applicable) + phase report lists the exact tests
run with pass/fail. UI-only "done" is prohibited by the brief and by §2 above.
