# PHASE 6 REPORT — Public Multilingual Website

**Status: COMPLETE (test-gated).** Date: 2026-12-24 · Base: `ab16068` (Phase 5)

## A. Summary
The public website is live in fa (RTL), ar (RTL) and en (LTR) at `/{locale}`: homepage with CMS slider, news ticker, stats strip and one category row per category (intro panel + up to 4 campaign cards), campaigns list with category filter + text search + pagination, campaign detail with progress/amounts/gallery/series stages/related campaigns and the donation widget, news list/detail, public reports list/detail, CMS static pages, and the contact page. Design follows the supplied mock (green/red palette, semantic tokens so the OQ-02 brand decision remains a token change); the client's original logo file is reused unmodified in the header.

## B. Implemented features
- Locale routing: `/` redirects by Accept-Language (fa default); middleware stamps `x-mk-locale` so the root layout sets `<html lang dir>` correctly per locale (fa/ar RTL, en LTR); `/admin/*` stays fa/RTL outside the locale segment; invalid locales 404 with localized not-found pages.
- Homepage: hero slider from CMS-selected published news (autoplay with hover/focus pause, reduced-motion respect, arrows + dots; static brand hero when no slider items), latest-news ticker, public stats strip (active campaigns, confirmed collected total, published reports — from the new `/api/v1/public/stats`, never hand-typed), one row per category with intro panel + preview cards, latest published reports row.
- Campaigns: list page with category filter and title/summary text search (new `q` param on the public API, fa-source translations, drafts excluded — tested), pagination via API totals; detail page with hero image, sanitised description HTML, progress (collected/target/remaining), end date, location, gallery, series stages with per-stage published-report counts and current-stage marker, related campaigns.
- Donation widget (per campaign): preset/custom Rial amounts, optional first/last name, required mobile (validated server-side), CSRF + Idempotency-Key; success message is honest about R1 (pending record, no gateway, not counted in totals until a verified payment confirms it).
- News/reports/pages: list + detail rendering published content only, locale fallback to fa (API-provided), Jalali dates + Persian digits for fa, Arabic-Indic digits for ar, Gregorian/Latin for en (Intl).
- Contact page: CMS settings contact details (when set) + the Phase-5 contact form (CSRF, rate-limited server-side).
- Media: public images via variant URLs with client-side fallback card→thumb→original (API never upscales); placeholders when a campaign/news item has no image.
- Fonts self-hosted (@fontsource Vazirmatn 400/600/700/800, Inter 400/600/700); logical CSS properties throughout; focus-visible rings; 44px touch targets; skip-link.

## C. Files
New: `src/lib/{pub-i18n,format,server-api}.ts`, `src/components/site/{Header,Footer,CampaignCard,MediaImage,HeroSlider,DonateWidget,ContactForm,LanguageSwitcher}.tsx`, `src/middleware.ts`, `src/app/[locale]/{layout,page,not-found}.tsx`, `src/app/[locale]/{campaigns,news,reports,pages/[slug],contact}` pages, `src/app/not-found.tsx`, `public/logo.jpg` (client original copy). API (additive): `featuredMediaId` on public campaign summaries, `mediaId` on gallery rows, `q` search param, `GET /api/v1/public/stats`. Tests: `test/public/public-site.integration.test.ts`. Removed: Phase-1 placeholder homepage `src/app/page.tsx`. Root layout rewritten for locale-aware html + fonts.

## D. Database changes
None (no migration this phase).

## E. Tests executed
New public-site API suite (3): `q` search finds fa title substring and excludes drafts, no-match empty; summary+detail expose `featuredMediaId` and gallery `mediaId`, draft slug 404s publicly; stats counts only public-visible campaigns with confirmed collections (250000) excluding the draft. Full suite: **93 passed, 0 failed** (11 files). Strict typecheck ✅; web production build ✅ (all `/{locale}` routes + admin routes + middleware). Live smoke (PGlite-backed API seeded with category/campaign/news/slider, production web on :3100): `/`→`/fa`, Accept-Language en→`/en`; `/fa` 200 with campaign/slider/category content, `lang="fa" dir="rtl"`, localized percent `۲۵٪`; `/en` `lang="en" dir="ltr"`; `/ar` `lang="ar" dir="rtl"`; campaign detail shows donate widget + amounts; news detail renders body; search `?q=سیل` finds the campaign; missing campaign → localized 404; contact + reports empty state render; `/admin/login` unaffected (`lang="fa"`); `/xx` → 404. Defects found by smoke & fixed: root-layout locale (middleware header stamp; child params don't reach root layout) and Latin percent digits (now `fmtNum`-localized). Docker still NOT EXECUTED (Phase-8 follow-up).

## F. Known issues
- Brand palette follows the mock (ADR-0008 provisional); OQ-02 confirmation (recolour logo vs adopt teal/magenta vs keep both) remains a client decision — token-level change when decided, logo file itself is used as supplied.
- Search matches fa source translations only in R1 (documented; ar/en UI text search can join the requested locale later without API breakage).
- Slider image is the news featured media; campaigns without images get a branded placeholder (no fabricated stock photos).
- `dangerouslySetInnerHTML` is used for CMS bodies — safe because the API sanitises with an allow-list on every write (Phase 3/5), never on read; do not bypass the API writers.

## G. Security
Public pages only ever render published/active content (API-gated; drafts 404 — smoke-tested); donation widget cannot fake confirmation (pending-only endpoint, server validation, CSRF + idempotency); contact form CSRF + server rate limit; no donor data is exposed by any public endpoint (amounts are aggregates only); media URLs expose only public assets (private 404s, Phase 5); HTML bodies are sanitised at write time.

## H. Deployment status
Unchanged (Docker execution pending host verification — Phase 8). `next start` warns about standalone output in smoke (expected; production uses `node .next/standalone/server.js` per Dockerfile).

## I. Deliverable
`deliverables/MiandarKhedmat_Phase6.zip` (verified; hash in delivery message).

## J. Next phase
Phase 7 — Integration & QA: end-to-end flows (donate → finance → report → publish), accessibility/responsive checks, performance sanity, backup/restore drills (documented + scripted where possible without Docker), test-suite consolidation, bug fixing.

## K. Approval
Proceeding per client instruction; Phase 6 gate = 93/93 green + builds green + live locale/responsive smoke green.
