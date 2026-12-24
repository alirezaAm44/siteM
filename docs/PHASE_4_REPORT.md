# PHASE 4 REPORT — Financial Management System

**Status: COMPLETE (test-gated).** Date: 2026-12-24 · Base: `df219ae` (Phase 3)

## A. Summary
Traceable finance is live: public pending donations (honest R1 state, idempotent), manual confirmed donations with phone normalisation, append-only adjustments/reversals, expenses with submit→approve maker-checker, internal campaign financial file with computed balance, private-document upload/download (authorised streaming only), scoped CSV/XLSX/PDF exports with phone masking, scoped aggregates (monthly series, by-campaign, cash vs non-cash), saved filters, and a payment subsystem whose callbacks verify server-side and are idempotent (fake-provider tested; no real gateway in R1). Migration `0002_phase4_finance` adds donation settlement tracking + expense approval notes.

## B. Implemented features
- Donations: independent records with mandatory normalised Iranian mobile (fa/ar digit + country-code tolerant), types (online/bank/cash/organisation/non-cash), sources (website/manual), references, confirmedAt/By; public endpoint creates `pending` only and never counts toward totals; idempotency-key replay returns the original; per-IP rate limit + CSRF on the public POST.
- Payments interface (`src/finance/payments.ts`): `initiate`/`verifyCallback` contract, `payment_attempts` initiation records, `handlePaymentCallback` (verify → dedupe by idempotency key → confirm exactly once; duplicate callback = no-op returning recorded outcome; bad signature mutates nothing). Unconfigured provider answers 409 — never fake success.
- Expenses: draft→submit(`pending_approval`)→approve/reject; maker≠checker enforced (creator cannot approve own expense, any account incl. super-admin when same person); approval note stored.
- Corrections: adjustments endpoint for donations & expenses; reversal delta computed server-side as −effective; full reversal flips donation to `reversed` while preserving the original row; effective amounts everywhere = base + Σ adjustments.
- Financial file: per-campaign donations/expenses/documents/audit-history + totals (collected effective, approved expenses effective, balance) — gated by scoped `donations:read` (404 out-of-scope).
- Documents: multipart upload (PDF/images by magic bytes, 10 MB cap) into private storage via media service; download streams bytes after session+scope checks with audit row and `no-store`; guessed ids 404; no public URL exists.
- Exports: donations CSV (BOM, escaping) & XLSX (exceljs), campaign PDF (pdfkit, Latin labels — see §F); all scope-filtered, phones masked unless `read_sensitive` in scope, all audited with row counts.
- Aggregates: monthly donations/expenses (effective amounts, SQL to_char grouping), by-campaign collected/target, cash vs non-cash — all inside the caller's scope conditions.
- Saved filters: per-user CRUD with ownership checks.
- Admin finance page (Persian): manual donation form, donations/expenses tables, adjustment form, expense submit/approve/reject, financial-file viewer, export download links.

## C. Files
New: `src/finance/{payments,finance.service,finance.routes}.ts`, `src/media/media.service.ts`, `test/finance/finance.integration.test.ts`, web `src/app/admin/finance/page.tsx`. Schema: `finance.ts` (+settlement cols, +approval_note), migration `0002_phase4_finance.sql`. Updated: `src/server.ts` (multipart + finance routes + provider dep), `test/helpers.ts` (temp media roots).

## D. Database changes
Migration 0002: `donations.settlement_status` (unsettled/settled CHECK, default unsettled) + `settled_at`; `expenses.approval_note`. Executed on fresh DB in tests (all migrations chain).

## E. Tests executed
New finance suite (19): phone normalisation (fa digits/+98/spacing/rejects); public pending + idempotent replay + totals unchanged; bad phone/zero/ghost campaign; CSRF-less public POST 403; manual confirmed + masking (`0912•••43` without read_sensitive) + public total moves; out-of-scope manual create 404; scoped list isolation; adjustment −20000 → 100000 then full reversal → 0 + status reversed + original amount preserved; expense maker-checker (creator blocked, independent approver succeeds); financial-file balance 200000−50000=150000; cross-campaign file 404; document upload/download byte round-trip; cross-admin download 404 + anon 401 + no public media URL; disguised-exe upload 400; CSV masking/no-B-rows; XLSX PK magic; PDF %PDF + hex-encoded slug present; aggregates scoped to A only; payment callback: bad-signature no-op, good confirms once, replay duplicate with counted-once total (777000); unconfigured callback route 409; saved-filters per-user CRUD. Full suite: **79 passed, 0 failed** (9 files). Strict typecheck + web build (`/admin/finance`) ✅. Docker still NOT EXECUTED (Phase-8 follow-up).
Three defects found & fixed during this phase (kept honest): +98 phone normalisation dropped trunk 0; aggregates SQL used table aliases incompatible with drizzle-generated scope fragments (500s); pdfkit hex-encodes text (test assertion corrected, route sets compress:false).

## F. Known issues
- PDF labels are Latin-script (pdfkit has no Arabic/Persian shaping — Persian glyphs would disconnect); amounts/dates/slugs are exact, per-donor phone included per sensitivity; full localized data via CSV/XLSX. Revisit if a shaping-capable renderer is adopted.
- Settlement status is recorded/filterable; automatic settlement reconciliation arrives with a real gateway (Phase 4 interface ready).
- Exports cap at 100 rows per request in R1 (pagination exists); async large exports are a documented scale path, not implemented.
- Document preview in admin UI is download-only (no inline viewer) — deliberate for private files.

## G. Security
Scope-filtered SQL for lists/aggregates/exports (same builder as dashboard); two-step 404/403 on finance objects; phone masking by default + export auditing; private bytes only via authorised audited stream (test-proven cross-admin 404); upload type detection by content (sharp metadata / PDF magic), size cap, traversal-safe stored paths; callback verification + idempotency precedes any confirmation; no DELETE routes for finance records exist.

## H. Deployment status
Unchanged (Docker execution pending host verification — Phase 8). Media roots are env-configured volumes in Compose (`media-private` mounted only into api).

## I. Deliverable
`deliverables/MiandarKhedmat_Phase4.zip` (verified; hash in delivery message).

## J. Next phase
Phase 5 — CMS & Admin Content Management: news/pages/slider/public-reports workflow (draft→approve→publish), TipTap rich-text admin, full media library (public uploads + variants + picker), settings, homepage configuration, audit viewer, contact messages.

## K. Approval
Proceeding per client instruction; Phase 4 gate = 79/79 green + builds green.
