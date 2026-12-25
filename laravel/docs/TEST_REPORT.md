# Test report — Laravel edition

## Environment used for this report

The migration was authored in a sandbox **without PHP or Composer**
(packagist unreachable), so `vendor/` could not be installed and the PHPUnit
suite could not be executed there. This report records honestly:

- ✅ **Executed here:** static syntax verification of **all 155 PHP files**
  (app, config, database, routes, lang, tests, bootstrap) with a PHP parser —
  0 syntax errors. Cross-reference checks: every `route('…')` used in
  controllers/views exists in `routes/*.php`; every controller `view('…')`
  target exists on disk; every Blade `@extends/@include` resolves.
- ⏳ **Written, not executed here:** the PHPUnit suite below. Run
  `php artisan test` after `composer install` (local or cPanel) — see
  INSTALL_LOCAL.md. **Do not treat these as passed until executed.**

## Suite overview

| File | Coverage |
|---|---|
| `tests/Unit/TotpServiceTest` | RFC 4226/6238 vectors, window, replay rejection |
| `tests/Unit/SanitizeServiceTest` | script/handlers/`javascript:`/iframe/control-char smuggling |
| `tests/Unit/JalaliTest` | Nowruz anchors 1403–1405, 2026-12-25 → 1405/10/4, leap years |
| `tests/Unit/PermissionServiceTest` | deny-default, global, series-scope, campaign-exact |
| `tests/Unit/MoneyTest` | en grouping + fa digits/ریال |
| `tests/Feature/PublicSiteTest` | root redirect, published-only, locale fallback, draft 404, news/page/search/contact validation + honeypot |
| `tests/Feature/AuthTest` | login/logout, generic error, lockout, disabled user, MFA flow + replay guard, password reset session invalidation, HttpOnly cookie |
| `tests/Feature/AuthorizationTest` | super-admin bypass, no-grant deny, campaign-scope 404 masking, read≠write 403, manual-donation two-step, grant escalation blocked |
| `tests/Feature/FinanceTest` | balance math, expense maker-checker over HTTP, self-approve blocked, public donate pending + idempotent, null-driver callback never succeeds, HMAC verify + replay + tamper |
| `tests/Feature/MediaTest` | text-as-png rejected, html rejected, real PNG ok, private media 404 for others, polyglot neutralised by re-encode, >10 MB rejected |
| `tests/Feature/XssAndPublicApiTest` | stored XSS sanitised on write + escaped on render, reflected XSS escaped, SQLi probes return empty, public API shapes, malformed media id → clean 404 (audit F-01) |
| `tests/Feature/TranslationJobTest` | unconfigured provider fails loudly (no fake rows), fake translator draft→review→apply, manual-lock force permission |
| `tests/Feature/ExportTest` | CSV sensitive masking, permission-gated sensitive export, export permission required, XLSX/PDF outputs |

All tests use SQLite `:memory:`, array session/cache/mail and the `sync`
queue (see `phpunit.xml`), so they run identically locally and on cPanel.

## How to run

```bash
cd laravel
composer install
php artisan test
```

Expected: all green. If PhpSpreadsheet/DomPDF are unavailable in a minimal
environment, the two export tests skip themselves explicitly.
