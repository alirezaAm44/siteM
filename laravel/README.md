# Miandar Khedmat — Laravel Edition

A complete, independent Laravel 12 implementation of the Miandar Khedmat
charity platform, built to run on **ordinary PHP/MySQL shared hosting
(cPanel)** — no Node.js, no Redis, no Docker, no long-running processes.

The original TypeScript build (Next.js + Fastify + PostgreSQL) lives in the
repository root and remains untouched as the reference implementation.

## Features

- **Public site** (fa/ar/en, RTL/LTR): home with hero slider & news ticker,
  campaigns + online donation, news, financial reports, content pages,
  contact form, search — Blade templates, static CSS/JS in `public/assets`.
- **Admin panel** (real, full CRUD): users & scoped permission grants,
  TOTP MFA, campaigns/categories/series, trilingual content editing with
  AI-translation jobs (draft → review → publish), news/pages/slider/media,
  manual + online donations, expenses (maker-checker), financial
  adjustments, private campaign documents, CSV/XLSX/PDF exports,
  audit log, saved filters, settings.
- **Finance integrity**: integer minor-unit amounts, idempotency keys,
  server-side gateway verification only (never trust browser return),
  replay protection, maker-checker approvals.
- **Security**: Argon2id, CSRF, strict security headers, rate limiting,
  magic-byte upload validation with GD re-encoding, public/private media
  split, audit logging with redaction, deny-by-default scoped RBAC.
- **JSON API**: `/api/v1/public/…` parity endpoints + signed payment callback.

## Quick start (local)

```bash
cd laravel
composer install
cp .env.example .env
php artisan key:generate
# edit .env → DB_CONNECTION=mysql (or sqlite)
php artisan migrate
php artisan db:seed      # creates admin from SEED_ADMIN_* in .env (≥12 chars)
php artisan serve        # http://127.0.0.1:8000/fa
```

Full guide: [docs/INSTALL_LOCAL.md](docs/INSTALL_LOCAL.md) ·
cPanel: [docs/INSTALL_CPANEL.md](docs/INSTALL_CPANEL.md)

## Documentation

| Doc | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | system design & key decisions |
| [docs/INSTALL_LOCAL.md](docs/INSTALL_LOCAL.md) | local development setup |
| [docs/INSTALL_CPANEL.md](docs/INSTALL_CPANEL.md) | shared-hosting deployment, step by step |
| [docs/DATABASE.md](docs/DATABASE.md) | schema, permission model, operations |
| [docs/I18N.md](docs/I18N.md) | fa/ar/en, RTL, Jalali dates, money |
| [docs/TRANSLATION_API.md](docs/TRANSLATION_API.md) | AI translation wiring & workflow |
| [docs/PAYMENTS.md](docs/PAYMENTS.md) | gateway interface & verification rules |
| [docs/SECURITY.md](docs/SECURITY.md) | security controls & hardening checklist |
| [docs/BACKUP.md](docs/BACKUP.md) | backup/restore procedures |
| [docs/FEATURE_PARITY.md](docs/FEATURE_PARITY.md) | old vs. new feature comparison |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | what was tested, how, and results |
| [docs/FEATURE_INVENTORY.md](docs/FEATURE_INVENTORY.md) | the migration checklist |

## Requirements

PHP 8.2+ (pdo_mysql, mbstring, openssl, tokenizer, xml, ctype, json,
bcmath, fileinfo, gd, zip; intl recommended), MySQL 8/MariaDB 10.4+
(or SQLite), Composer 2 for install.

## Tests

```bash
php artisan test
```

See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for coverage details and the
honest execution status in the authoring environment.

## Status

Complete application code + tests + docs. Online payments use the standard
gateway interface (drivers: `null`, `hmac`) until real gateway credentials
are supplied; AI translation likewise activates by setting
`AI_TRANSLATION_DRIVER` (see docs). Never commit `.env` or secrets.
