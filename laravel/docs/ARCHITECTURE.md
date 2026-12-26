# Architecture — Miandar Laravel Edition

## Overview

A monolithic Laravel 12 application (PHP 8.2+) designed to run on ordinary
shared cPanel hosting: Apache + PHP-FPM/mod_php, MySQL/MariaDB, local
filesystem, database-backed sessions/cache, synchronous queue. No Node.js,
no Redis, no Docker, no long-running processes are required at runtime.

```
Browser
  │
  ├─ public site  /{locale}/…            Blade + static CSS/JS (public/assets)
  ├─ JSON API     /api/v1/public/…       read-only parity endpoints
  ├─ Payments     /api/v1/payments/callback  (server-to-server, signed)
  └─ Admin        /admin/…               session auth + CSRF + TOTP MFA
        │
   Laravel app (app/)
    ├─ Http/Controllers (Public, Auth, Admin, Api)
    ├─ Services        permissions, finance, media, sanitize, TOTP,
    │                  translation, payments, exports, settings, audit
    ├─ Models          Eloquent (campaigns, donations, expenses, media…)
    └─ Middleware      locale, security headers, idle-session, permission, MFA
        │
   MySQL/MariaDB ── storage/app/{public,private-media} ── cron (schedule:run)
```

## Request lifecycle highlights

- **Locale routing:** public URLs are prefixed `/{fa|ar|en}`. `SetLocale`
  middleware resolves the locale (prefix → user preference → session → `fa`),
  sets `dir=rtl|ltr`, and shares `$locale/$isRtl` with all views.
- **Security headers** are applied to every response by middleware (CSP,
  nosniff, referrer policy, HSTS on HTTPS) — defence in depth on top of the
  web-server layer (see `public/.htaccess`).
- **Idle timeout:** authenticated sessions expire after 8h idle; absolute
  lifetime is 12h (`SESSION_LIFETIME=720`, database driver).
- **Authorisation:** deny-by-default scoped grants (see `DATABASE.md`).
  List endpoints filter by the caller's scoped campaign ids; detail/write
  endpoints use two-step visibility (unreadable → 404, readable-but-not-
  writable → 403) to avoid existence oracles — same model as the original
  TypeScript build (`docs/PERMISSIONS.md` in the repo root).

## Key design decisions (vs. the original Node build)

| Area | Original | Laravel edition | Why |
|---|---|---|---|
| Runtime | Node servers + Docker | PHP-FPM + Apache, files only | cPanel shared hosting |
| Database | PostgreSQL 16 | MySQL/MariaDB | shared-hosting standard; `LIKE` instead of `ILIKE`, no `jsonb` |
| Cache/sessions | Redis (optional) | database driver | zero extra services |
| Queue | — | `sync` (cron `schedule:run` for jobs) | shared hosting has no workers |
| Frontend build | Next.js build step | committed static CSS/JS in `public/assets` | no Node on host |
| Translations | per-locale rows + statuses | **kept** (`*_translations`, `machine` drafts, manual locks) | workflow parity |
| Sanitizer | hand-rolled allow-list | DOMDocument allow-list walker | parity, zero dependencies |
| XLSX/PDF | libs | PhpSpreadsheet / DomPDF | standard, host-installable via Composer |
| Finance reports | `financial_reports` + `public_reports` | single `public_reports` workflow (internal drafts are unpublished reports) | one entity, same states/permissions (`financial_reports:*` grants still honoured as read/create aliases in policy) |

## Finance integrity rules

1. Campaign balance = Σ successful donations + Σ adjustments − Σ approved expenses.
2. Donations carry a unique `idempotency_key`; retries return the original row.
3. Online payments verify server-side (signature + amount + reference) before
   `successful`; the browser return page never marks anything successful.
4. Expenses are maker-checker: creator and submitter cannot approve.
5. Callback replays are no-ops (row lock + status guard).

## Media pipeline

Uploads are detected by **magic bytes** (`finfo` + `getimagesize`), capped at
10 MB, images re-encoded through GD (strips polyglot payloads), stored under
UUID names on `public_media`/`private_media` disks. Private files are served
only through an authorised controller route; SVG is rejected.
