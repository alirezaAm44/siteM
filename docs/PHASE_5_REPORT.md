# PHASE 5 REPORT — CMS & Admin Content Management

**Status: COMPLETE (test-gated).** Date: 2026-12-24 · Base: `b9f74ad` (Phase 4)

## A. Summary
The CMS is live: news and pages with draft → scheduled → published lifecycles (in-process scheduler promotes due items), a homepage slider fed from published news, public reports with maker-checker approval (approval and publication are separate audited steps), site settings with a public-safe subset, rate-limited contact messages, a scoped audit viewer, and a media library with public variant streaming. Admin UI adds TipTap rich-text editing plus CMS, Media, Users & Permissions, Settings, and Audit pages. Migration `0003_phase5_cms` adds `contact_messages` (31 tables total).

## B. Implemented features
- News: slug-validated create (409 on duplicate), fa source + ar/en translations (fa edit marks unlocked machine rows `stale`, manual-locked rows untouched), featured media, publish now or schedule future date, trash/restore. Public list/detail show published only, with locale fallback to fa.
- Scheduler (`src/lib/scheduler.ts`): 30s poll promoting due `scheduled` news/pages via guarded status updates (concurrent-safe), audited; started with the API server, stoppable on shutdown.
- Pages: same lifecycle; public read by slug, published only.
- Slider: admin CRUD on `slider_items`; public feed joins published news, respects enabled flag and optional start/end window, summary override wins over the article summary.
- Public reports: draft → submit → approve (maker≠checker, needs `public_reports:approve` in campaign/global scope) → publish (needs `public_reports:publish`; unpublished approvals stay invisible — DB CHECK published⇒approvedBy+publishedAt upheld), reject with note, unpublish. Campaign-scoped access follows the two-step 403/404 rule; unlinked reports need the global grant.
- Settings: key/value rows; admin read/update (audited, keys listed); public endpoint exposes only the allow-listed subset (siteName, tagline, heroSlogan, contactEmail, contactPhone, address, socialLinks).
- Contact messages: public POST with CSRF + per-IP rate limit (10/hour) + schema validation; admin list (pages:read or super).
- Audit viewer: global-audit grant/super sees all; campaign-scoped viewers see only their campaign's rows (SQL scope condition over `audit_logs.campaign_id`); action/resource filters.
- Media library: upload (public/private, magic-byte detection, 10 MB), variants (thumb/card/hero, no upscaling), public streaming `/api/v1/public/media/:id[/:variant]` with immutable caching, private assets answer 404 publicly, delete blocked (409) while referenced by campaigns/news/reports/categories/documents/gallery.
- Admin UI: `/admin/cms` (news/pages/slider/reports with TipTap bodies, schedule picker, translation editor), `/admin/media` (upload + library), `/admin/users` (create user, grant-row editor with resource/action/scope incl. per-campaign scope ids, activate/deactivate), `/admin/settings`, `/admin/audit`. TipTap toolbar (PDF-grade basics: bold/italic/heading/lists/link/image/table); all HTML re-sanitised server-side on save.

## C. Files
New: `src/cms/cms.routes.ts`, `src/media/media.routes.ts`, `src/lib/scheduler.ts`, `test/cms/cms.integration.test.ts`, web: `src/components/RichTextEditor.tsx`, `src/app/admin/{cms,media,users,settings,audit}/page.tsx`. Schema/migration: `contact_messages`, `drizzle/0003_phase5_cms.sql`. Updated: `src/server.ts` (media+CMS routes, scheduler start), `src/lib/api.ts` (FormData uploads), layout nav (+audit), globals.css (editor styles), migrations test (31 tables).

## D. Database changes
Migration 0003: `contact_messages` (name/contact/subject/message, status CHECK new/read/archived). No other schema changes; report approval reuses existing columns.

## E. Tests executed
New CMS suite (11): media upload→public card variant streams with immutable cache, private upload 404s publicly, unknown variant 404; referenced-media delete 409; news draft invisible → past-date publish → public; future schedule invisible → promoter (DB-aged) flips to published → public; fa edit staleness vs manual-lock preservation; trash/restore; slider only published+enabled items with override summary; report lifecycle (publish-before-approve 409, maker approve blocked ≥403, independent approve OK, approved-but-unpublished still 404 public, publish → 200, unpublish → 404); settings public subset excludes internal keys; contact CSRF 403 + valid send + admin list; audit scoping (root sees rows, unscoped editor sees none). Migrations test updated for 31 tables. Full suite: **90 passed, 0 failed** (10 files). Strict typecheck ✅; web build ✅ all new admin routes (`/admin/cms`, `/admin/media`, `/admin/users`, `/admin/settings`, `/admin/audit`). Defects found & fixed: upload response now includes variants; test source image enlarged so the card variant legitimately exists (no-upscale rule); migrations-test table count. Docker still NOT EXECUTED (Phase-8 follow-up).

## F. Known issues
- Report approval is recorded on the row (`approvedById`) while status remains `pending_approval` until the separate publish step — intentional two-step, visible in UI badges.
- Scheduler is in-process (single API instance assumption holds for R1 Compose); multi-instance deployments should move promotion to a leader/queue (Phase 8 note).
- TipTap link/image insertion asks for a URL (media picker inserts by pasting the public media URL); a visual picker is a future polish, not a functional gap.
- Settings values are free-form JSON per key; type validation lives in the admin form + public allow-list.

## G. Security
All CMS mutations require session + CSRF + permission grants; HTML sanitised with the Phase-3 allow-list before storage on every save path (news/pages/reports, all locales); public endpoints only ever expose published content; report campaign scoping closes cross-campaign reads (list filtering + single-object 403/404); settings public subset is an explicit allow-list; contact form is CSRF+rate-limited; private media has no public route (test-proven); media delete is reference-checked.

## H. Deployment status
Unchanged (Docker execution pending host verification — Phase 8). Scheduler needs no new infrastructure.

## I. Deliverable
`deliverables/MiandarKhedmat_Phase5.zip` (verified; hash in delivery message).

## J. Next phase
Phase 6 — Public Multilingual Website: fa/ar RTL + en LTR public pages from the CMS APIs, homepage slider, campaign pages with progress, news/reports, donation widget (public pending endpoint), contact page, SEO/meta, design-system fidelity to the supplied reference.

## K. Approval
Proceeding per client instruction; Phase 5 gate = 90/90 green + typecheck/build green.
