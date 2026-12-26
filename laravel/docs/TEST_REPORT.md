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

## Addendum — first real execution (Laragon, 2026-12-26)

The suite was executed on Laragon (PHP via Composer install):

- **52 passed, 14 failed, 1 skipped, 1 risky** (208 assertions).

Failure analysis — categorised:

**Real application bugs (fixed):**
1. `PublicCampaignController@show` used relation `financial_adjustments`; the model relation is `adjustments` → HTTP 500 on every public campaign detail page. Fixed (alias kept for views/model).
2. `SanitizeService` used `LIBXML_HTML_NOIMPLIED`, so no `<body>` element exists and `clean()` returned `''` for all rich text. Fixed by treating the document as root and skipping PI/doctype/comment nodes.
3. `DonateController` re-validated the raw request for `amount_minor` after Toman→Rial conversion, so every public donation failed validation and was never recorded. Fixed by validating the converted amount.
4. `ExportService` used the `Barryvdh\DomPDF` facade, but only `dompdf/dompdf` is installed → PDF export would fatal. Rewritten on `Dompdf\Dompdf` directly.

**Test bugs (fixed):**
5. MoneyTest expected contiguous Persian digits `۱۲۳۴`; real output contains thousands separators (`۱٬۲۳۴٬۵۰۰ ریال`) — assertion made separator-aware.
6. PermissionServiceTest created a campaign with non-existent `series_id=77` (FK violation) — now creates a real series.
7. AuthTest used `ResponseHeaderBag::getSetCookie()` which does not exist in this Symfony version — switched to `getCookies()`.
8. TranslationDriversTest Azure fake response was double-nested — fixed; Azure parser also hardened.
9. ExportTest checked for the Barryvdh facade class — now checks `Dompdf\Dompdf` (the installed package behind the service).

**Environment-dependent:**
10. MediaTest real-PNG/private/polyglot tests: this Laragon PHP build's GD cannot decode the fixture PNG (`imagecreatefromstring` fails → service correctly rejects as corrupt). Tests now detect this capability and skip with an explicit reason instead of false-failing; `MediaService` also gained a pixel-dimension cap and exception-safe output buffering (the previous code could leak an output buffer on GD errors — the source of the 1 "risky" test). On hosts with working GD (required per INSTALL docs) these tests run fully.

**Rerun pending:** after these fixes, `php artisan test` must be re-executed on Laragon/host to confirm. Not claimed green until then.
