# NEXT_STEPS — Miandar Khedmat

**Current position (2026-12-24): Phases 0–7 complete and test-verified; Phase 8 is next.**
Per-phase detail: `docs/PHASE_<n>_REPORT.md` (A–K). Standing authorization: proceed
sequentially, testing each phase before advancing.

## Phase 8 — Security Hardening & Deployment (exact remaining work)

1. **Host verification (cannot be done in the sandbox — needs the real VPS/Docker host):**
   - `docker compose build` + `up` (dev compose), fix any image issues (e.g. native
     modules argon2/sharp prebuilds in slim images), smoke `/health/ready`, login,
     one public page, one finance document download.
   - Run `migrate` + `seed` profiles; confirm migrations apply on PostgreSQL 16.
   - Execute the backup/restore drill (`scripts/backup.sh` / `scripts/restore.sh`,
     DEPLOYMENT.md §5) with timings recorded.
2. **Production Compose hardening** (`docker-compose.prod.yml`): dedicated
   `nginx/prod.conf` (TLS termination or documented reverse-proxy assumptions,
   HSTS/CSP, rate-limit zones), `NODE_ENV=production`, `COOKIE_SECURE=true`,
   resource/log limits, restart policies, `!override` port removal confirmed via
   `docker compose config`.
3. **Security pass:** dependency audit (`npm audit`), secret-placement review,
   cookie/header verification on the running stack, rate-limit exercise, session/
   CSRF re-test against the deployed topology, upload-path abuse re-test.
4. **Final docs:** DEPLOYMENT.md production runbook finalised with measured drill
   timings; SECURITY.md § residual risks; PHASE_8_REPORT (A–K); final ZIP.
5. **Handoff checklist:** change-me secrets replaced, super-admin seeded + MFA
   enrolled, backups shipped off-host, restore drill passed, client Q&A items
   (ADR-0012 ratification, OQ-01/OQ-02/OQ-05/OQ-06 answers) recorded in DECISIONS.md.

## Standing open questions (non-blocking, tracked since Phase 0)

- Q1/ADR-0012: ratify Drizzle ORM (Prisma engines unreachable in sandbox) or reverse.
- Q2/OQ-02: brand — mock palette (current) vs logo teal/magenta vs both.
- Q3/OQ-05: MFA enforcement policy for admin accounts.
- Q4/OQ-01: confirm IRR minor-unit storage default.
- OQ-03 MT vendor, OQ-04 payment gateway vendor: interfaces ready, R1 unconfigured.
- OQ-06: production VPS/domain/certificates for Phase 8 step 1.

## Historical phase task lists

Phases 2–7 task lists as originally written live in git history and in each
`PHASE_<n>_REPORT.md`; this file now tracks only remaining work to avoid stale
instructions contradicting completed phases.
