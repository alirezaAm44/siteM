# DATABASE_SCHEMA — Miandar Khedmat (proposal, Phase 0)

Phase 0 proposal, **implemented in Phase 1** with Drizzle ORM models + SQL migrations
(ADR-0012 explains the Prisma→Drizzle deviation). Schema sources:
`apps/api/src/db/schema/*.ts`; generated migrations: `apps/api/drizzle/`
(0000_init.sql, 29 tables). Phases 2–6 extend it only via new migrations. PostgreSQL 16. All primary keys: `uuid` (gen_random_uuid).
All timestamps: `timestamptz`. Money: **`bigint` minor units + `char(3)` currency**
(never float/numeric for money in application math; display formatting is separate).

## 1. Entity overview (ERD)

```mermaid
erDiagram
  USER ||--o{ PERMISSION_GRANT : has
  USER ||--o{ SESSION : holds
  USER ||--o{ AUDIT_LOG : acts
  CAMPAIGN_CATEGORY ||--o{ CATEGORY_TRANSLATION : translated
  CAMPAIGN_CATEGORY ||--o{ CAMPAIGN : groups
  CAMPAIGN_SERIES ||--o{ CAMPAIGN : contains
  CAMPAIGN ||--o{ CAMPAIGN_TRANSLATION : translated
  CAMPAIGN ||--o{ DONATION : receives
  CAMPAIGN ||--o{ EXPENSE : spends
  CAMPAIGN ||--o{ CAMPAIGN_DOCUMENT : attaches
  CAMPAIGN ||--o{ PUBLIC_REPORT : publishes
  DONATION ||--o{ FINANCIAL_ADJUSTMENT : corrected_by
  EXPENSE ||--o{ FINANCIAL_ADJUSTMENT : corrected_by
  NEWS ||--o{ NEWS_TRANSLATION : translated
  NEWS ||--o{ SLIDER_ITEM : featured_in
  PUBLIC_REPORT ||--o{ REPORT_TRANSLATION : translated
  PAGE ||--o{ PAGE_TRANSLATION : translated
  MEDIA_ASSET ||--o{ MEDIA_VARIANT : has
```

## 2. Identity & permissions

| Table | Key columns | Notes/constraints |
|---|---|---|
| `users` | id, email (unique, citext), display_name, password_hash (Argon2id), is_super_admin bool, is_active bool, mfa_secret_enc (nullable), mfa_enabled_at, last_login_at, failed_login_count | `is_super_admin` is the only built-in privilege (break-glass). Soft-disable via `is_active`; hard delete prohibited for users with audit rows |
| `sessions` | id, user_id FK, token_hash (unique), ip, user_agent, expires_at, revoked_at, created_at | Server-side revocable sessions; cookie carries opaque id only |
| `password_resets` | id, user_id, token_hash, expires_at, used_at | Single-use, short TTL (design Phase 2) |
| `permission_grants` | id, user_id FK, resource text, action text, scope_type (`global/category/series/campaign`), scope_id uuid nullable (null ⇔ global), created_by FK, created_at; **unique(user,resource,action,scope_type,scope_id)** | The entire authorisation model (PERMISSIONS.md). No `roles` table in R1; UI "presets" expand to grants |
| `login_attempts` | id, email, ip, success bool, created_at | Feeds throttling; pruned by scheduler |

## 3. Campaigns

| Table | Key columns | Notes |
|---|---|---|
| `campaign_categories` | id, slug unique, icon_media_id FK nullable, image_media_id nullable, sort_order int, is_active bool, created/updated | Dynamic data, not code (FR-B1). `sort_order` drives homepage rows |
| `category_translations` | category_id, locale, name, description, **translation_status**, **is_manual_locked bool**, source_hash | PK (category_id, locale), locale ∈ {fa,ar,en} |
| `campaign_series` | id, slug unique, created/updated (+ translations table `series_translations` same pattern) | A series is organisational; stages are campaigns |
| `campaigns` | id, slug unique, category_id FK, series_id FK nullable, featured_media_id, target_minor bigint, currency char(3), starts_at, ends_at, status (`draft/active/paused/completed/archived`), internal_notes (never public), location_text, sort_order | Public collected/progress are **computed** (view/query over confirmed donations), never stored as writable counters |
| `campaign_translations` | campaign_id, locale, title, summary, description_html (sanitised), translation_status, is_manual_locked | PK (campaign_id, locale) |
| `campaign_media` | campaign_id, media_id, kind (`gallery/featured`), sort_order | Gallery ordering |

Indexes: `campaigns(status, category_id, sort_order)`, `campaigns(series_id)`,
unique slug, partial index on active campaigns. Check: `ends_at > starts_at` when both set; `target_minor >= 0`.

## 4. Finance (integrity-first)

| Table | Key columns | Notes |
|---|---|---|
| `donations` | id, campaign_id FK, amount_minor bigint, currency, donor_first_name?, donor_last_name?, donor_phone (normalised, **required**), type (`online/bank_transfer/cash/organisation/non_cash`), source (`website/manual`), status (`pending/confirmed/failed/cancelled/reversed`), payment_reference?, transaction_id? unique-nullable, idempotency_key unique-nullable, created_by_user_id? (manual only), confirmed_at?, confirmed_by?, notes, created/updated | Check `amount_minor > 0` for cash-like types (non-cash may carry valuation rules — Phase 4 decision). **No DELETE**: corrections are `financial_adjustments` |
| `expenses` | id, campaign_id FK, amount_minor, currency, category text, description, occurred_on date, status (`draft/pending_approval/approved/rejected`), created_by FK, approved_by? FK, approved_at?, created/updated | Maker≠checker optional-configurable (Phase 4) |
| `financial_adjustments` | id, subject_type (`donation/expense`), subject_id, kind (`reversal/adjustment`), delta_minor signed, currency, reason (required), created_by FK, reverses_id? self-FK, created_at | Append-only. Effective amount = original + Σ adjustments; public totals include only confirmed, non-reversed effect — exact rule pinned+tested Phase 4 |
| `campaign_documents` | id, campaign_id, media_private_id FK, kind (`donation_proof/expense_invoice/report_source/other`), uploaded_by, created_at | Bytes live in private storage; row is metadata only |
| `payment_attempts` | id, donation_id?, provider text, provider_ref?, idempotency_key unique, state, raw_callback_hash, created/updated | R1: schema + interface only (no gateway). Callback replay must be a no-op (idempotency) |
| `saved_filters` | id, user_id, name, filter_json (validated shape), created_at | Per-user (FR-C6) |

Indexes: `donations(campaign_id, status, created_at)`, `donations(donor_phone)`,
`donations(created_at)`, `expenses(campaign_id, status)`,
unique partial indexes for `transaction_id`/`idempotency_key` where not null.
**Balance is always computed** (`Σ confirmed donations − Σ approved expenses ± adjustments`) in SQL — there is no mutable balance column to drift.

## 5. CMS content

| Table | Key columns | Notes |
|---|---|---|
| `news_articles` | id, slug unique, featured_media_id, status (`draft/scheduled/published/archived/trashed`), published_at?, created_by, updated_by, | + `news_translations(article_id, locale, title, summary, body_html, …)` |
| `pages` | id, slug unique (`about`/`contact`/…), **kind**, status… | + `page_translations` same pattern; About/Contact are rows, editable in CMS (FR-D2) |
| `slider_items` | id, news_article_id FK, sort_order, summary_override?, is_enabled, starts_at?, ends_at? | CMS-managed (FR-D3); public query enforces window+enabled+article published |
| `public_reports` | id, campaign_id? FK, title_media_id (card image), status (`internal/draft/pending_approval/published` — see §6), prepared_by, approved_by?, approved_at?, published_at?, summary | + `report_translations`. Public API exposes only `published` |
| `settings` | key PK, value_json, updated_by, updated_at | Site name, contact info, social links, feature flags (e.g. `payments_enabled=false` in R1) |

**Trash model:** content tables carry `status='trashed'` + `trashed_at/by` (restore = status back), never physical delete in app code. Hard purge (if ever) is a separate, super-admin, audited job — out of R1 scope.

## 6. Public-report workflow states

`internal` (raw financial view — not a report row state exposed publicly) →
report row: `draft → pending_approval → published` (reject returns to `draft` with
note). Publishing requires `public_reports:approve` **and** `publish` in scope.
This is the DB-level expression of "three levels" (FR-C5): internal tables are
never queried by the public API.

## 7. Multilingual pattern (all content tables)

Translations are separate rows per locale with:
`translation_status ∈ {source, machine, machine_reviewed, manual, stale}` and
`is_manual_locked bool`. Rules (FR-A8): the `fa` row is the source of truth in R1;
MT may write `ar`/`en` rows **only when `is_manual_locked = false`**; any human edit
sets `is_manual_locked=true, translation_status='manual'`; re-translation of a
locked row requires an explicit authorised action (permission `translations:force`)
and is audit-logged. UI strings live in code dictionaries (typed keys), not the DB.

## 8. Media

| Table | Key columns |
|---|---|
| `media_assets` | id, storage_class (`public/private`), relative_path (unique), mime, size_bytes, width/height?, alt_text?, uploaded_by, created_at, checksum_sha256 |
| `media_variants` | id, asset_id FK, variant (`thumb/card/hero/original`), relative_path, width/height | 

Upload pipeline (Phase 2/5): validate magic-bytes + extension allow-list, strip
metadata, generate variants, store private assets outside any web-served directory.

## 9. Audit

`audit_logs`: id, actor_user_id? (null=system), action, resource, resource_id?,
campaign_id? (denormalised for scoped audit queries), metadata_json (**PII-redacted
by writer**), ip, created_at. Append-only: app role has INSERT+SELECT, no UPDATE/DELETE
grant. Written in the same DB transaction as the mutation it describes.

## 10. Conventions & migration strategy

- The Drizzle schema (`apps/api/src/db/schema/*`) is the code-first source; every change = new `drizzle-kit generate` migration, reviewed in git. No auto-migrate on boot in production (explicit `db:migrate` step / Compose `migrate` profile).
- Seeds (Phase 1+): super-admin bootstrap via env-guarded command (never a committed password), locales, initial categories as *data* only when the client supplies them.
- Enums are text + CHECK constraints (portable, migration-friendly) rather than pg enums.
- Every table: `created_at/updated_at`; every content/finance row: creator references where applicable.
- Foreign keys `ON DELETE RESTRICT` for finance/audit-related relations — deletion of a campaign with donations must fail at the DB, not just the UI.

**Phase 0 honesty note:** this schema is a *proposal*. Collisions (e.g. non-cash
valuation, report templates) are expected to refine it in Phases 3–5 migrations.
