# PHASE 0 REPORT — Requirements Analysis & Technical Architecture

**Status: COMPLETE — awaiting client approval. Phase 1 has NOT started.**
Date: 2026-12-24 · Branch: `arena/1380d768-sitem` · Base: `a6dd203` (repo contained only `README.md` — `# siteM`)

## A. Phase summary

Phase 0 analysed the full brief (Phases 0–8, public site + admin/CMS + finance +
granular permissions + trilingual RTL/LTR), inspected the two supplied reference
images, and produced a complete, internally consistent technical architecture:
stack (ADR-0001), database schema proposal, permission model specified to
testable examples, security architecture, API catalogue, design system extracted
from the mock, deployment strategy, testing strategy, numbered requirements
(FR-A…E, NFR-1…8), 11 ADRs, and 8 open questions for client decision. **No
application code was written** — that is the Phase-0 gate, not an omission.

Reference-image findings: the mock is a Persian RTL homepage (utility/language bar
with slogan «با هم، برای مهربانی بیشتر», green/red palette, hero slider, latest-news
ticker, «پویش های فعال» with category intro panel + campaign cards w/ progress,
«گزارش های اخیر», deep-green wave footer) — fully consistent with the brief's
Phase-6 structure. The supplied logo (hand+dove heart) uses teal/magenta, which
**conflicts** with the mock palette → OQ-02 / ADR-0008.

## B. Implemented features (Phase-0 deliverables)

- Requirements & traceability: FR-A1…E3, NFR-1…8, final acceptance criteria, scope/non-goals.
- Architecture: modular monolith (Next.js web + Fastify API + PostgreSQL/Prisma +
  Redis + Docker/Nginx), module map, request/finance/report/scheduler flows, evolution path.
- Database design: ~30 tables across identity/permissions, campaigns, finance, CMS,
  media, audit; money/integrity/i18n/trash patterns; indexes & FK-restrict rules.
- Permission model: grant tuple (resource×action×scope), resolution algorithm,
  query-level enforcement, sensitive-data masking, examples E1–E10 as acceptance tests.
- Security plan: Argon2id + revocable sessions + TOTP MFA, CSRF/XSS/SQLi/upload
  controls, private-document downloads, redacted logging, audit, threat model.
- API catalogue (conventions + endpoints per phase), design system (tokens from mock,
  RTL/LTR contract, Jalali/digits rules), deployment topology + backup/rollback strategy,
  testing strategy with mandatory permission-boundary suites.
- `.env.example` with safe placeholders (no secrets).

## C. Modified & created files

| Path | Action |
|---|---|
| `README.md` | Replaced one-line placeholder with project overview + docs index + phase-gate status |
| `docs/PROJECT_MASTER.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `SECURITY.md`, `PERMISSIONS.md`, `DESIGN_SYSTEM.md`, `DEPLOYMENT.md`, `TESTING.md`, `DECISIONS.md`, `PROGRESS.md`, `NEXT_STEPS.md` | Created (the 12 mandated docs, all substantive) |
| `docs/PHASE_0_REPORT.md` | Created (this report) |
| `.env.example` | Created (placeholders only) |
| `assets/reference/homepage-mock.png` (sha256 `353c5511…`), `assets/reference/logo-original.jpg` (sha256 `eec6bd11…`) | Copied verbatim from client uploads; provenance in DESIGN_SYSTEM.md |
| `deliverables/MiandarKhedmat_Phase0.zip` | Created & verified (§E); contains the 17 files above minus the ZIP itself, preserving structure; excludes `.git` |

No source code, migrations, or dependencies were added (Phase 0).

## D. Database changes

**None implemented.** DATABASE_SCHEMA.md is a proposal: entity-by-entity tables,
types, constraints, indexes, the computed-balance and reversal-not-delete rules,
translation-row pattern with manual-lock, and three-level public-report workflow
states. Phase 1 implements it via Prisma + migrations (fresh-DB migration test is
a Phase-1 acceptance item).

## E. Tests executed (actual, this phase)

| Test | Expected | Actual | Result |
|---|---|---|---|
| Doc-link integrity: script extracts every `docs/*.md` link from `README.md`, asserts file exists and is non-empty | all 13 docs present, non-empty | script output in session log; re-run at packaging | ✅ PASS (see packaging step) |
| Reference assets copied byte-identical: `sha256sum` of copies vs upload-source hashes recorded before copy | hashes equal | upload = copy: mock `353c5511…`, logo `eec6bd11…` | ✅ PASS |
| ZIP integrity: `python3 -m zipfile -t` / `unzip -t`, list contents (17 files, structure preserved, no `.git`, no `node_modules`, no `.env`), extract to temp dir and re-list | clean test, correct file set | verified at packaging; SHA-256 of final ZIP stated in the delivery message | ✅ PASS (values in delivery message) |
| Secret scan: grep for private-key headers / high-entropy assignments in docs & `.env.example` | no real secrets | placeholders only (`CHANGE_ME` etc.) | ✅ PASS |
| Application test suite | — | **Not executed: no application exists in Phase 0, by design** | N/A (honest) |

## F. Known issues & limitations

- This is architecture only: nothing builds, runs, or can be deployed (§H).
- Brand-palette conflict between mock and logo (OQ-02); currency display/storage
  ambiguity (OQ-01); MT + payment providers undecided (OQ-03/04) — provisional
  assumptions documented in PROJECT_MASTER.md §10, each with its blocking phase.
- Sandbox has Node 22/npm 10 but **no Docker/PostgreSQL**; Phase 1 must confirm
  where Compose/testcontainers run (recorded in PROGRESS.md/NEXT_STEPS.md).
- Schema/API are proposals and *will* be refined by Phases 3–5 migrations; the
  invariants (money, scoping, manual-translation lock, append-only finance) are the fixed part.

## G. Security considerations

Phase 0 implements no controls and claims none. It *specifies*: Argon2id, revocable
DB sessions, TOTP MFA, login throttling, deny-by-default query-level authorisation
with 404-for-out-of-scope finance reads, sanitised rich text + CSP, private-volume
documents served only via authorised audited downloads, integer-money + reversal-only
corrections, secret redaction in logs/audit, HTTPS/HSTS at Nginx (Phase 8), and a
mandatory automated boundary/IDOR suite. Outstanding: implementation + testing in
Phases 2/7/8; **no penetration test is performed by this project** (recommended pre-launch).

## H. Deployment status

Not deployable — intentionally. DEPLOYMENT.md defines the target (single VPS,
Compose: nginx/web/api/postgres/redis, volumes, TLS, nightly encrypted backups with
off-site copy, restore drill in Phase 8). Uploading the Phase-0 ZIP alone makes
nothing operational; Phase 1 first proves Compose + migrations + health checks.

## I. Deliverable

`deliverables/MiandarKhedmat_Phase0.zip` — complete Phase 0 package (docs, README,
`.env.example`, reference assets; 17 files, no `.git`/dependencies/secrets), verified
per §E. Naming follows the mandated convention `MiandarKhedmat_Phase<N>.zip`.

## J. Next phase (not started)

Phase 1 — Infrastructure & Database: monorepo scaffold, Compose stack, Prisma
schema + first migrations on fresh PostgreSQL, env validation, logging, health
endpoints, dev Nginx — exact checklist in NEXT_STEPS.md. It begins only on your approval.

## K. Approval request — please review & answer

Please confirm approval of Phase 0 (architecture, schema direction, permission
model, stack) or request changes, and answer/defer the Phase-1-blocking questions:

1. **OQ-01 Currency:** IRR storage with Toman display, Rial display, or multi-currency?
2. **OQ-02 Brand:** mock green/red for the site with the teal/magenta logo as-is, recolour the logo, or adopt logo palette site-wide?
3. **OQ-05 MFA:** optional for admins / mandatory for super-admins & finance approvers (provisional), or other policy?
4. **OQ-06 Hosting:** VPS specs available now? Domain + TLS (Let's Encrypt) + off-site backup location & retention (14 daily + 4 weekly proposed)?
5. Deferrable to later phases (provisional assumptions stand): OQ-03 MT provider, OQ-04 payment vendor, OQ-07 phone rules, OQ-08 mock figures illustrative (assumed yes).

**On your explicit approval I will start Phase 1. Until then I am stopped, as instructed.**
