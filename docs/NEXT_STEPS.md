# NEXT_STEPS — Miandar Khedmat

## Gate (do first)

1. Client reviews `docs/PHASE_1_REPORT.md` (A–K).
2. Client **ratifies or reverses ADR-0012** (Drizzle ORM instead of Prisma).
3. Client runs (or asks us to schedule) the Docker follow-up on a Docker-capable
   host: `cp .env.example .env` → set secrets →
   `docker compose up --build` → `docker compose --profile tools run --rm migrate`
   → `... seed` → open `http://localhost:8080` and `curl /api/health/ready`.
   Any failure there is a Phase-1 defect to fix before Phase 2, not a Phase-2 task.
4. Client answers/deferrs **OQ-05 MFA policy** (needed to design Phase 2 correctly)
   and confirms OQ-01 currency default (IRR) or overrides it.
5. Explicit approval: "approve Phase 1, proceed to Phase 2". **Until then: stop.**

## Phase 2 — Authentication & Authorization (exact task list, not started)

1. Identity services in `apps/api/src/identity/`:
   - Argon2id password hashing/verification (params from `seed.ts`, rehash-on-login).
   - Login endpoint with per-account + per-IP throttling (Redis counters, DB fallback),
     generic errors, `login_attempts` writes, lockout/backoff policy test-covered.
   - Server-side sessions: opaque token cookie (`HttpOnly; Secure` per env, `SameSite=Lax`),
     hash stored in `sessions`, absolute+idle expiry, rotation on login/privilege change,
     logout + admin-disable revocation; CSRF synchroniser token for state-changing calls.
   - Password-reset flow: single-use hashed tokens (`password_resets`), short TTL;
     delivery via admin-mediated reset until a mail provider is chosen (gap reported honestly).
   - MFA TOTP: enrol/verify/disable + recovery codes, secret encrypted at rest;
     enforcement per client's OQ-05 answer (default assumption recorded in SECURITY.md §3).
2. Permission engine in `apps/api/src/permissions/`:
   - Grant resolver + scope-`where` builder over `permission_grants` + catalogue
     from `@miandar/shared`; super-admin bypass with audit marker; deny-by-default guards.
   - `users` CRUD + grant replacement endpoint (actor may not grant beyond own rights;
     last-super-admin protection), audit-logged.
   - Session/auth guards wired into Fastify; 401 vs 403 vs 404-for-scoped-finance semantics.
3. Minimal admin auth UI shell in `apps/web` (login page fa) **only as needed to test
   real flows end-to-end** — full CMS/admin arrives Phase 5. No fake screens: every
   button must call a real endpoint.
4. Tests (all executed, reported verbatim): authN suite (hash verify, session lifecycle,
   revocation, throttling, reset single-use, MFA), **PERMISSIONS.md E1–E10 boundary suite**
   against PGlite (and native PG in Docker follow-up), IDOR probes on `:id` routes that
   exist by then, privilege-escalation attempts (self-grant, tampered grant sets).
5. Docs: API_DOCUMENTATION (auth/identity sections implemented), SECURITY (mail gap,
   MFA policy as decided), PERMISSIONS (any clarifications), TESTING results,
   PROGRESS/NEXT_STEPS. Build `MiandarKhedmat_Phase2.zip` (exclude node_modules/dist/.next,
   include lockfile+migrations), verify integrity, A–K report, **stop for approval**.

## Standing rules for every phase

- Implement → permission/boundary tests → docs → verified ZIP → A–K report → **stop**.
- New decision ⇒ ADR. Changed requirement ⇒ PROJECT_MASTER amendment + ADR note.
- Never mark a UI-only feature done; never claim a test that didn't run;
  never commit secrets, real .env, or node_modules.
