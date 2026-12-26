# PHASE 3 REPORT — Campaign Management

**Status: COMPLETE (test-gated; proceeding per client instruction).** Date: 2026-12-24 · Base: `3678349` (Phase 2)

## A. Summary
Dynamic campaign categories, series and campaigns with scoped CRUD, publish/archive workflow, per-locale translations with manual-lock + machine-translation interface, gallery linking, computed confirmed-only collected totals/progress, and the public read API (categories with per-category preview, campaign list/detail incl. series stages and related campaigns). Admin campaigns page (Persian) for categories/series/campaigns. No schema migration needed (Phase-1 tables already carried the model).

## B. Implemented features
- Categories: create/list/patch (slug, sortOrder, active, icons)/delete (409 with campaigns)/per-locale translation PUT; series: create/list with translations.
- Campaigns: create (scope-checked against target category/series; slug/date/target validation), scoped list/get (404 out-of-scope, 403 readable-but-forbidden — two-step rule), patch (incl. category-move scope re-check), publish (draft→active, needs `campaigns:publish`), archive (needs `campaigns:delete`), fa translation seeded at create, per-locale translation PUT (sanitised HTML, manual lock for ar/en, source-hash refresh + machine-row stale marking on fa edit), auto-translate route (dedicated `translations:update` grant; provider unconfigured ⇒ `providerConfigured:false`, no writes), gallery link/unlink endpoints.
- Totals: `campaignCollectedMinor` = Σ confirmed donations + Σ their adjustments (floor 0); progress % capped 100 — computed everywhere, never stored.
- Public API: `/public/categories` (active only, ordered, ≤4 preview cards each), `/public/campaigns` (visible statuses only, category filter by slug, pagination), `/public/campaigns/:slug` (translation fallback fa→requested, gallery paths, series stages with counts, related). Draft/archived ⇒ 404; `internalNotes` never serialised publicly.
- HTML sanitisation choke point (`src/lib/sanitize.ts`, allow-list incl. links/images/tables) applied on every rich-text write; XSS payload test proves script/onclick/javascript: stripping.
- MT interface (`src/i18n/translator.ts`): provider contract + `autoTranslateCampaign` implementing the manual-lock invariant (locked rows skipped & reported; up-to-date machine rows skipped via sourceHash).

## C. Files
New: `src/campaigns/campaigns.routes.ts`, `src/lib/sanitize.ts`, `src/i18n/translator.ts`, `test/campaigns/campaigns.integration.test.ts`; web `src/app/admin/layout.tsx` (nav shell), `src/app/admin/campaigns/page.tsx`, admin CSS. Updated: `src/server.ts` (campaign routes + translator dep), `src/config/env.ts` (`MT_PROVIDER`/`MT_API_KEY` optional).

## D. Database changes
None (no migration). Uses Phase-1 `0000_init.sql` tables/constraints as designed.

## E. Tests executed
New Phase-3 suite (13): category CRUD/409/400/disable/reorder/delete-conflict; scoped list isolation (E2), out-of-scope get+patch 404 with row unchanged (E1), create scope allow/deny (E10), publish 403-without-grant / 200-with-grant (E7 core), public draft-404 + internalNotes absence + confirmed-only collected (30000 of 30000+99999 pending+5000 failed) + progress 15%, locale fallback flag, series stages enumeration, manual-lock vs fake-MT (locked en untouched, ar machine-translated), unconfigured-provider route honesty, XSS sanitisation. Full suite: **60 passed, 0 failed** (8 files). Strict typecheck + web build (`/admin/campaigns`) ✅. Docker run still NOT EXECUTED (Phase-1 follow-up carried to Phase 8).

## F. Known issues
- Series PATCH/per-locale PUT endpoints not yet exposed (create-with-translations only; series names are organisational metadata — Phase 5 CMS completes editing).
- Public summaries use per-campaign queries (N+1 acceptable at R1 scale; batch optimization noted for Phase 6 perf pass if needed).
- Auto-translate requires the dedicated `translations:update` grant (super-admin in tests); no real MT provider wired (OQ-03) — interface + lock semantics fully tested with a fake provider.
- Featured/gallery media *upload* arrives Phase 5 (linking to existing assets works now; tests link by id).

## G. Security
Scope checks server-side on every admin campaign route (two-step 404/403); public serializers exclude internal notes and draft/archived rows at SQL level; rich text sanitised on write; slug/date/target validation; audit on create/update/publish/archive/translation/auto-translate. No new unauthenticated surface beyond read-only public GETs.

## H. Deployment status
Unchanged from Phase 2 (api image includes campaign routes; Docker execution still pending a Docker host).

## I. Deliverable
`deliverables/MiandarKhedmat_Phase3.zip` (verified; hash in delivery message).

## J. Next phase
Phase 4 — Financial Management: donations (public pending + manual confirmed), payments-interface with idempotency, expenses with maker/checker approval, adjustments/reversals, private documents, campaign financial file, scoped filters/saved filters, CSV/XLSX/PDF exports, aggregates/charts data.

## K. Approval
Proceeding per client instruction; Phase 3 gate = suite above all green (60/60).
