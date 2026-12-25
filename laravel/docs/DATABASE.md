# Database — schema and operations

MySQL 8 / MariaDB 10.4+ (SQLite works too and is used by the test suite).

## Tables

| Table | Purpose |
|---|---|
| `users` | admin accounts (`is_super_admin` break-glass flag, `status`, `locale`) |
| `password_reset_tokens` | framework password-reset tokens (hashed, 30 min) |
| `sessions` | database session driver (12 h lifetime) |
| `cache`, `cache_locks` | database cache driver (throttles, settings, TOTP replay guard) |
| `permission_grants` | `(user_id, resource, action, scope_type, scope_id)` — deny-by-default RBAC |
| `user_mfa`, `user_mfa_backup_codes` | TOTP secret (AES-256-GCM via `APP_KEY`), backup-code hashes |
| `audit_logs` | append-only audit trail (actor snapshot, action, entity, campaign_id, metadata) |
| `settings` | key/value JSON (`siteName`, `tagline`, `heroSlogan`, `address`, `contactEmail`, `contactPhone`, `socialLinks`) |
| `saved_filters` | per-user saved list filters |
| `categories`, `campaign_series` | organisational taxonomies with fa/en/ar names |
| `media_assets` | files: `uuid`, `visibility` (public/private), `disk`, `path`, mime, size, dimensions, alt×3 |
| `campaigns` | slug, status, featured, goal/currency, cover, period |
| `campaign_translations` | per-locale title/short/description/meta + `translation_status` + `is_manual_locked` |
| `donations` | manual + gateway donations; `amount_minor` bigint; statuses pending/successful/failed; idempotency key |
| `expenses` | maker-checker workflow draft → pending_approval → approved/rejected |
| `financial_adjustments` | signed corrections with reason |
| `campaign_documents` | private financial documents attached to campaigns |
| `payment_attempts` | every gateway initiate/verify event (payload stored redacted) |
| `news_posts` / `news_translations` | news content |
| `content_pages` / `page_translations` | static pages (about, …) |
| `slider_items` | homepage hero slides |
| `public_reports` / `public_report_translations` | published financial reports with totals snapshot |
| `contact_messages` | public contact-form inbox |
| `translation_jobs` | AI translation queue (draft → review → applied) |

Conventions: money is integer minor units (`*_minor`, Rials for IRR);
statuses are strings validated in app layer (no DB enums — portable);
`created_at/updated_at` everywhere except `audit_logs` (created only);
foreign keys with cascade for owned children, null-on-delete for authorship links.

## Permission model (short version)

A grant is one tuple `(resource, action, scope_type, scope_id?)` with
`resource:action` from `App\Support\PermissionCatalog` (same catalogue as the
original `docs/PERMISSIONS.md`). Scopes: `global` ⊃ `series`/`category` ⊃
`campaign`. Super admins bypass checks (break-glass, audited).

## Common operations

```bash
php artisan migrate                # apply migrations
php artisan migrate:rollback       # undo last batch (careful in production)
php artisan db:seed                # settings + categories + about + admin (env)
SEED_DEMO_CONTENT=true php artisan db:seed   # + demo campaigns (never in production)
php artisan miandar:backup         # mysqldump + media copy (docs/BACKUP.md)
```

> MySQL note: migration `000011` (`media_assets.campaign_id`) intentionally has
> no FK (table created before `campaigns`); integrity is enforced in app layer.
