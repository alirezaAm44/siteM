# DECISIONS — Architecture Decision Records

Append-only. Superseding an ADR means adding a new one that references the old.

## ADR-0001 — Modular monolith: Next.js web + Fastify API, PostgreSQL + Prisma, Redis, Docker Compose/Nginx
**Status:** proposed (Phase 0), pending approval.
**Context:** Brief mandates PostgreSQL/Prisma, granular server-side permissions, VPS deployment, SSR-friendly public site.
**Decision:** Stack as in ARCHITECTURE.md §3.
**Alternatives rejected:** single Next.js full-stack (couples authZ-critical code to RSC, harder HTTP-level authZ tests); NestJS (framework weight/magic for a small codebase); Express (weaker built-in validation); MongoDB (finance/relational integrity is core); Kubernetes (operational overkill for one VPS).
**Consequences:** two images to build; shared TS types via `packages/shared`; cookie-domain config must be deliberate.

## ADR-0002 — Money as integer minor units + currency code; balances always computed
Never float, never a stored mutable balance. `SUM()` over confirmed donations/approved expenses ± adjustments. Display (Rial/Toman, grouping, Jalali) is presentation-only. Currency confirmed per OQ-01.

## ADR-0003 — Server-side revocable sessions (DB-stored, hashed token ids)
Rejected stateless JWT for admin auth: instant revocation on disable/permission-incident outweighs JWT's stateless benefit at this scale. Argon2id for passwords; TOTP MFA designed Phase 2 (enforcement per OQ-05).

## ADR-0004 — No fixed roles; permission grants (resource×action×scope) only
`is_super_admin` is the sole built-in privilege. UI presets, if any, expand to grants. This is a brief requirement, recorded here so future phases don't reintroduce role tables "for convenience".

## ADR-0005 — Storage split: public vs private media volumes
Financial documents have no URL; authorised streaming download only. Storage-driver interface kept for a future S3-compatible move. Rejected: single public uploads dir with "unguessable" filenames (unguessable ≠ authorised).

## ADR-0006 — Release 1 ships no real payment gateway; provider interface only
`PaymentProvider{initiate,handleCallback,verify}` + `payment_attempts` schema with idempotency. Online donations remain `pending` in R1 and the UI must say so. Manual (bank/cash/org/non-cash) donations are fully functional. Vendor choice is OQ-04.

## ADR-0007 — Content i18n via per-locale translation rows with manual-lock
`fa` source; MT writes only unlocked rows; human edit locks; force-overwrite is a separate audited permission. Provider undecided (OQ-03) — interface only in R1. UI strings stay in typed code dictionaries.

## ADR-0008 — Brand palette: mock (green/red) provisional for the site; supplied teal/magenta logo preserved pending OQ-02
Semantic colour tokens localise the eventual client decision to a token swap. The logo file is archived unmodified in `assets/reference/`.

## ADR-0009 — Append-only finance & audit; corrections as adjustments; app-level trash for content
DB FKs `RESTRICT` on finance relations; audit table INSERT/SELECT only for the app role.

## ADR-0010 — Redis is acceleration, not record
Rate-limit/cache/locks only; PostgreSQL remains able to run the system (slower) if Redis is down — token/session truth lives in PG. Queue extraction only on measured need.

## ADR-0011 — Phase gating is part of the architecture process
No phase starts without explicit client approval; each phase's ZIP + tests + report are the approval artefact. (Recorded because brief §3 is normative, not advisory.)
