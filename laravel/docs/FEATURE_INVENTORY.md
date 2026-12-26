# Feature Inventory — Miandar Laravel Edition

Source of truth for parity with the original Node.js build
(branch `arena/1380d768-sitem`, docs in repo-root `docs/`).
Status values: `planned` → `done` → `tested`. A feature is only `tested`
when an automated test or a live check in this repo proves it.

## Public site

| # | Feature | Original | Laravel target | Status |
|---|---------|----------|----------------|--------|
| P1 | Home: hero slider, featured campaigns grid, latest news, stats band | Phase 6 `[locale]/page.tsx` | `HomeController`, `home.blade.php` | planned |
| P2 | Campaigns list (category filter, search, sort, pagination) | `/public/campaigns` | `CampaignController@index` | planned |
| P3 | Campaign detail + goal progress + donate box | campaign page | `CampaignController@show`, `DonateController` | planned |
| P4 | Campaign financial transparency (approved expenses, totals) | public reports | campaign show + reports | planned |
| P5 | News list + detail | `/public/news` | `NewsController` | planned |
| P6 | Content pages (about etc. by slug) | `/public/pages` | `PageController@show` | planned |
| P7 | Public financial reports list + detail | `/public/reports` | `PublicReportController` | planned |
| P8 | Contact page + form (rate-limited, honeypot) | settings contact | `ContactController`, `contact_messages` | planned |
| P9 | Global search (campaigns/news/pages) | list search params | `SearchController` | planned |
| P10 | Three locales fa/ar/en, RTL/LTR, locale switcher | `[locale]` routing | `/{locale}` prefix, `dir` per locale | planned |
| P11 | Branded 404/403/500 pages | Next not-found | `errors/*.blade.php` + fallback route | planned |
| P12 | Public JSON API parity (`/api/v1/public/*`) | Fastify public routes | `app/Http/Controllers/Api/*` | planned |

## Identity, auth, permissions

| # | Feature | Original | Laravel target | Status |
|---|---------|----------|----------------|--------|
| A1 | Session login/logout, hashed session server-side (database driver) | `auth.service.ts` | `Auth\LoginController`, session=database | planned |
| A2 | Argon2id password hashing (OWASP params via framework) | `passwords.ts` | `Hash` (argon2id if available, else bcrypt) | planned |
| A3 | Login throttling: 5 failures/15 min lock per email+IP | `throttle.ts` | `RateLimiter` + lockout message | planned |
| A4 | Generic login error (anti-enumeration) + dummy verify timing | audit F-02 | `LoginController` | planned |
| A5 | Password reset (30 min, single-use, hashed token) | `auth.service.ts` | Laravel broker, `passwords.expire=30` | planned |
| A6 | MFA TOTP (RFC 6238, encrypted secret, backup codes) | `totp.ts` | `TotpService`, MFA setup + challenge | planned |
| A7 | Session idle timeout 8h / absolute 12h | audit test 1 | `IdleSessionTimeout` middleware + session lifetime | planned |
| A8 | CSRF double-protection (framework token on all POST) | `guards.ts` | `VerifyCsrfToken` (default) | planned |
| A9 | Granular grants: resource:action × scope global/category/series/campaign | `permissions/engine.ts` | `PermissionService`, `permission_grants` | planned |
| A10 | Super admin break-glass flag | `users.is_super_admin` | `users.is_super_admin` | planned |
| A11 | Two-step visibility: unreadable → 404, readable-not-writable → 403 | campaigns routes | policies + controllers | planned |
| A12 | Grant-escalation guard (`users:manage_permissions`, no self-escalation) | `users.routes.ts` | `UserController` grants handling | planned |

## Campaigns & CMS

| # | Feature | Original | Laravel target | Status |
|---|---------|----------|----------------|--------|
| C1 | Categories CRUD + reorder | campaign_categories | Admin `CategoryController` | planned |
| C2 | Campaign series CRUD | campaign_series | Admin `SeriesController` | planned |
| C3 | Campaigns CRUD, publish/archive, featured | campaigns | Admin `CampaignAdminController` | planned |
| C4 | Per-locale translation rows with status + manual lock | §7 multilingual pattern | `campaign_translations` etc. | planned |
| C5 | News CRUD + publish | news | Admin `NewsAdminController` | planned |
| C6 | Pages CRUD + publish | pages | Admin `PageAdminController` | planned |
| C7 | Slider items CRUD + order + link | slider | Admin `SliderController` | planned |
| C8 | Settings (siteName, tagline, contacts, socials, heroSlogan...) | `PUBLIC_SETTING_KEYS` | `SettingsService`, admin settings | planned |
| C9 | AI translation jobs: fa→en/ar drafts → review → approve; locked rows protected | FR-A8 (planned in R1) | `TranslationJob`, drivers, admin queue | planned |
| C10 | Media library: upload (magic bytes, 10MB, image re-encode, PDF), public/private | `media.service.ts` | `MediaService`, admin media | planned |
| C11 | Campaign documents (private financial docs) | campaignDocuments | `CampaignDocument` + private media route | planned |

## Finance

| # | Feature | Original | Laravel target | Status |
|---|---------|----------|----------------|--------|
| F1 | Donations unified (manual + gateway), statuses pending/successful/failed | donations | `Donation`, `DonateController`, admin | planned |
| F2 | Manual donation recording by staff (permission-gated) | `POST /admin/donations/manual` | Admin `DonationController@storeManual` | planned |
| F3 | Idempotency key (no duplicate donations on retry) | payments.ts | `donations.idempotency_key` unique | planned |
| F4 | Payment gateway interface; never trust return URL; signature verify | payments.ts (interface-only R1) | `PaymentGateway` contract + Null driver | planned |
| F5 | Payment attempts audit trail | paymentAttempts | `payment_attempts` | planned |
| F6 | Expenses draft→submit→approve/reject, maker-checker | finance.routes.ts:445 | `ExpenseService` + policy | planned |
| F7 | Financial adjustments (signed, reasoned) | financialAdjustments | `FinancialAdjustment` | planned |
| F8 | Campaign balance = successful donations + adjustments − approved expenses | finance.service | `FinanceService` | planned |
| F9 | Public reports workflow draft→approval→publish with totals snapshot | public_reports | `PublicReport` workflow | planned |
| F10 | Donor PII masking (`donations:read_sensitive` gate) | PERMISSIONS E3 | `DonationResource`/views masking | planned |
| F11 | Exports CSV/XLSX/PDF (donations, expenses, reports, audit) | export actions | `ExportService` | planned |
| F12 | Saved filters per user/module | savedFilters | `SavedFilter` + admin UI | planned |

## Admin panel & ops

| # | Feature | Original | Laravel target | Status |
|---|---------|----------|----------------|--------|
| M1 | Dashboard KPIs (scoped to caller's grants) + recent audit | dashboard.routes | Admin `DashboardController` | planned |
| M2 | Users CRUD, disable, grants matrix UI, MFA reset | users.routes | Admin `UserController` | planned |
| M3 | Audit log viewer + export (campaign-scoped filtering) | audit_logs | Admin `AuditController` | planned |
| M4 | Contact messages inbox | — (new, parity-plus) | Admin `ContactMessageController` | planned |
| M5 | Profile: password change, MFA manage, locale pref | identity | `ProfileController` | planned |
| M6 | Installer/seed: first super admin from env | `db/seed.ts` | `DatabaseSeeder` | planned |
| M7 | Migrations runnable on MySQL/MariaDB (no jsonb/ILIKE) | Drizzle PG | `database/migrations` | planned |
| M8 | Scheduler-ready (cache prune, translation retry) via cron `schedule:run` | scripts | `routes/console.php` | planned |
| M9 | Backup scripts (db dump + files) for cron | scripts/backup.sh | `docs/BACKUP.md` + artisan command | planned |

## Security parity checklist (from 2026-12-25 audit)

- F-01 fixed by design: UUID route params validated (`whereUuid`), media
  decode errors → 400 validation, never 500 leak.
- F-02 fixed: dummy Argon2id verify for unknown/disabled users.
- F-03 fixed: Laravel throttle on login + route throttle on donate/contact.
- F-04 fixed: security headers in `SecurityHeaders` middleware (also set in
  `public/.htaccess`), `poweredBy` n/a in Laravel (no X-Powered-By header by default in PHP? PHP exposes X-Powered-By: PHP/x.y — `expose_php=Off` recommended in guide; middleware strips it).
- F-05: Apache `.htaccess` sets `ServerTokens` equivalent guidance (PHP `expose_php`).
- F-06 fixed: audit/log redaction list covers code/token/donor fields; tokens never logged.
