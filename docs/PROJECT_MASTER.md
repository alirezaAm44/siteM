# PROJECT_MASTER — Miandar Khedmat

Status: **Phase 0 (analysis & architecture), awaiting approval.** This document is the
authoritative scope for all later phases. Changes require a DECISIONS.md entry.

## 1. Product definition

Miandar Khedmat (میان‌دار خدمت — "with kindness, for a better life") is a charity
management and public donation platform with two environments:

1. **Public website** — discover campaigns (پویش‌ها), read news, view approved public
   financial reports, learn about the organisation, and donate without an account.
2. **Admin system** — a Persian-first CMS/operations dashboard to manage campaigns,
   categories, series, donations, expenses, documents, news, reports, media, users,
   permissions and settings — with campaign-level data isolation between administrators.

## 2. Goals & non-goals (release 1)

Goals: trustworthy public transparency (only *approved+published* reports are public);
complete financial traceability (no silent deletion/overwrite of financial records);
granular least-privilege administration enforced in the database layer; trilingual
fa/ar/en with correct RTL/LTR; operable on a single VPS via Docker Compose.

Non-goals for release 1: real payment-gateway charging (architecture + interfaces only,
Phase 4), donor accounts (explicitly excluded), native mobile apps, independent
penetration test (recommended before launch, not performed by this project — see SECURITY.md).

## 3. Users & actors

| Actor | Description |
|---|---|
| Visitor/donor | Anonymous or identified only by phone at donation; no account |
| Administrator | Staff user with a custom permission set (may be scoped to specific campaigns/categories/series) |
| Super administrator | Break-glass account (`is_super_admin`); can create users, grant any permission; audited |
| Auditor role (permission-combination, not a fixed role) | e.g. read+export financials organisation-wide |
| System | Scheduler (publishing), payment adapters (future), backup jobs |

There are **no rigid predefined operational roles** (requirement). "Roles" in the UI,
if shown, are merely named *presets* that expand into permission grants at assignment time.

## 4. Functional requirements (numbered for traceability)

### FR-A Public site
- **FR-A1** Header: logo, nav (Home, Campaigns, News, Reports, About, Contact), language
  selector (فارسی/العربية/English), search entry, prominent red "حمایت مالی" donate button.
- **FR-A2** Homepage: news slider (CMS-selected recent news, ordered, links to articles),
  latest-news ticker bar, campaign section, latest public reports section, footer.
- **FR-A3** Campaigns grouped **by category, one full-width row per category**: category
  intro panel on the right in RTL (icon/image, name, one-line description, "view all"),
  up to 4 active campaign cards beside it, horizontal scroll for the rest.
- **FR-A4** Campaign card: image, title, short description, collected amount, target,
  progress bar, end date, location. Collected = only *confirmed successful* donations.
- **FR-A5** Campaign detail page: description, gallery, progress, linked public reports,
  related campaigns; for series campaigns, previous stages with report summaries/links.
- **FR-A6** News list + full article pages; public reports list + full report pages (image cards).
- **FR-A7** About/Contact pages editable via CMS. Donation flow: no registration;
  phone mandatory, first/last name optional; mobile-friendly. No fake payment confirmation.
- **FR-A8** Multilingual fa (RTL), ar (RTL), en (LTR) for UI *and* content, with
  machine-translation support that **never overwrites manual translations** (§8).

### FR-B Campaigns
- **FR-B1** Dynamic categories: create/edit/disable/reorder, icon/image, descriptions,
  multiple locales. Initial seeds are data, not code constants.
- **FR-B2** Campaign Series vs independent campaigns. Each stage is a full campaign with
  own target, dates, donations, expenses, documents, reports, status.
- **FR-B3** Campaign fields: title/slug, description, featured image + gallery, category,
  optional series, target amount, start/end, status, internal notes (never public),
  public collected amount + progress (computed from confirmed donations).

### FR-C Finance
- **FR-C1** Donation record per contribution: id, campaign, amount+currency, donor
  first/last name (optional), **phone (mandatory)**, type (online/bank/cash/organisation/
  non-cash), source (website/manual), payment status, reference/transaction id,
  timestamps created/confirmed, notes. Reversible/adjustable, never silently deleted.
- **FR-C2** Payment subsystem interfaces: initiate / callback / server-side verify /
  reconcile, idempotency keys, duplicate-callback protection. No real gateway in R1;
  frontend redirects are never proof of payment.
- **FR-C3** Expense record: campaign, amount, category, description, date, creator,
  approval status + approver, supporting documents, audit timestamps.
- **FR-C4** Internal campaign financial file: confirmed donations, other contributions,
  expenses, computed balance, documents, internal notes, full audit history — visible
  only within permission scope.
- **FR-C5** Three reporting levels: (1) internal data, (2) prepared public report,
  (3) approved+published public report. Only level 3 is on the public site; publishing
  a financial report requires the approve/publish permission.
- **FR-C6** Filtering (date range, campaign(s), category, amount min/max, type, payment
  status, settlement status, donor phone), sorting, pagination, column selection, saved
  filters; Excel/CSV/PDF export; per-campaign and consolidated reports; charts (monthly
  donations/expenses, campaign comparison, target achievement, cash vs non-cash).
- **FR-C7** Corrections via reversal/adjustment records preserving the original; full
  financial audit log.

### FR-D CMS & admin
- **FR-D1** News, campaigns, categories, series, public reports, pages, media library,
  users, settings, homepage/slider configuration.
- **FR-D2** Rich-text editor (headings, paragraphs, lists, links, images, formatting,
  tables), featured image, draft → publish, scheduled publishing, edit, trash/restore.
- **FR-D3** Slider: pick news, order, edit summary, enable/disable, publication window;
  each slide links to its article.
- **FR-D4** Admin dashboard (Persian default): active-campaign, donation, expense stats,
  charts, recent activity/campaigns, quick actions, notifications — **all scoped** to the
  signed-in user's permissions, including aggregates and exports.
- **FR-D5** Media library with public vs private storage classes (§SECURITY).

### FR-E Identity & permissions
- **FR-E1** Admin login with Argon2id, secure revocable sessions, logout, password-reset
  architecture, rate-limiting/brute-force protection, session expiry, MFA (TOTP) support.
- **FR-E2** Granular grants: resource × action (create/read/update/delete/approve/publish/
  export/…) × scope (global / category / series / specific campaign(s)). Multiple grants
  per user. Enforced server-side **at query level**; UI hiding is cosmetic only.
- **FR-E3** Super admin creates users and assigns arbitrary grant combinations.

## 5. Non-functional requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-1 Security | OWASP ASVS-aligned controls; no public access to financial docs; secrets never logged | See SECURITY.md |
| NFR-2 Performance | Public pages usable on mid-range mobile networks/devices | SSR, image resizing, cache headers; budget set in Phase 6 |
| NFR-3 Availability | Single-VPS Docker Compose, healthchecks, restart policies | Documented RPO/RTO via backups (DEPLOYMENT.md) |
| NFR-4 Maintainability | Modular monolith, typed shared contracts, migrations-only schema changes | ARCHITECTURE.md |
| NFR-5 Accessibility | WCAG 2.2 AA for public site (contrast, focus, labels) | DESIGN_SYSTEM.md |
| NFR-6 Localisation | Correct RTL/LTR, Jalali dates for fa, locale-aware numbers | DATABASE_SCHEMA §i18n |
| NFR-7 Auditability | Immutable audit log for auth, permission, content-publish and all finance ops | DATABASE_SCHEMA |
| NFR-8 Testability | Automated unit/integration/e2e incl. permission-boundary suite | TESTING.md |

## 6. Constraints & assumptions

- Deployment target: Linux VPS + Docker Compose + Nginx + HTTPS (no assumption of
  managed Node hosting). See DEPLOYMENT.md. Node 22 LTS / PostgreSQL 16 assumed.
- Donor phone numbers are personal data: stored, masked in lists, visible only with
  `donations:read` scope + `readSensitive` handling (PERMISSIONS.md §6), never exported
  without `export` permission; exports are audit-logged.
- Amounts are integer minor units + ISO currency code; the display unit (Rial vs Toman)
  is a presentation concern — **decision OQ-01** must confirm the currency the charity
  books in (assumed IRR for storage, Toman formatting optional).
- Payment gateway vendor unknown (OQ-04); R1 ships the adapter interface + manual-entry
  donations only. Online flow ends at a clearly-labelled pending state, never "success".
- Machine-translation provider unknown (OQ-03); R1 ships provider interface + manual
  override/locking semantics. A provider key will be needed to enable auto-translate.

## 7. Scope by phase

Phases 0–8 exactly as commissioned (architecture → infra/DB → auth/permissions →
campaigns → finance → CMS → public/multilingual site → integration/QA → security/
deployment). Each phase ends with a verified ZIP `MiandarKhedmat_Phase<N>.zip`,
a phase report, and an explicit approval gate. **No phase starts without approval.**

## 8. Acceptance criteria (final — all must hold)

Public site, admin, campaigns, series, dynamic categories, donations, expenses,
traceable finance, report approval workflow, granular permissions, campaign-level
isolation, multilingual RTL/LTR, CMS, private document storage, executed automated
tests, deployment + backup/restore docs, verified final ZIP, zero known critical
defects. A feature counts only when its backend behaviour is implemented *and tested*;
a screen alone never counts.

## 9. Risks & dependencies (summary; detail in ARCHITECTURE.md §9)

Translation-provider cost/quality for Arabic; Jalali scheduling edge cases; unknown
payment-gateway contract; single-VPS availability ceiling; rich-text stored-XSS if
sanitisation is misconfigured; export/report performance on large ledgers.

## 10. Open questions requiring client decisions (blocking the noted phase)

| ID | Question | Needed by | Provisional assumption until answered |
|---|---|---|---|
| OQ-01 | Bookkeeping currency: IRR only, or IRR+Toman display? Any multi-currency? | Phase 1 (schema) / Phase 4 | Single currency column, default `IRR`, integer minor units |
| OQ-02 | Official brand: mock palette (green/red) or supplied logo (teal/magenta)? Are both the same organisation's marks? | Phase 1 (tokens) / Phase 6 | Mock palette is primary for the site; supplied logo kept as-is pending confirmation (DESIGN_SYSTEM §2) |
| OQ-03 | Machine-translation provider + budget (e.g. DeepL/Google/Azure/OpenAI)? Arabic quality owner? | Phase 6 | Provider-interface only; manual translations always win |
| OQ-04 | Future payment gateway vendor & sandbox credentials timeline? | Phase 4 (interface), later for real charging | Adapter interface + idempotency design only |
| OQ-05 | MFA: optional or mandatory for super-admin / finance approvers? | Phase 2 | TOTP optional for admins, mandatory scheme designed; super-admin strongly prompted |
| OQ-06 | VPS specs, domain, TLS (Let's Encrypt?), backup retention/off-site copy? | Phase 1/8 | 2 vCPU/4 GB min, Ubuntu 24.04, Docker Compose, daily `pg_dump` + media volume backup, 14-day retention proposed |
| OQ-07 | Phone-number validation/identity rules (Iranian mobile format only? uniqueness for donor matching?) | Phase 4 | Validate E.164-ish Iranian mobile `^09\d{9}$` after normalisation; no donor accounts |
| OQ-08 | Are the mock text figures (e.g. © ۱۴۰۵, ۲۵٪…) illustrative only? | Phase 6 | Yes — all content/data entered via CMS/seed, nothing hard-coded from mock |

Answers should be recorded as ADR entries in DECISIONS.md when given.
