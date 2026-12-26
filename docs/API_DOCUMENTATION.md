# API_DOCUMENTATION — Miandar Khedmat (proposed contract, Phase 0)

Implemented from Phase 1 onward. This catalogue is the Phase-0 contract proposal;
endpoints are added per phase via `/api/v1` (breaking changes ⇒ `/api/v2`).

## 1. Conventions

- **Base:** `/api/v1`. JSON everywhere (except file download/export streams).
- **Errors:** `{ "error": { "code": "...", "message": "...", "details": {...} } }`
  with stable machine codes (`VALIDATION`, `UNAUTHENTICATED`, `FORBIDDEN`,
  `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL`). HTTP semantics honoured
  (404-for-out-of-scope finance reads per PERMISSIONS.md).
- **Pagination:** `?page&limit` (default 20, max 100) → `{ items, page, limit, total }`,
  with `total` computed **inside the caller's scope** (never a global count).
- **Filtering:** typed query params per resource (documented per endpoint as built);
  filters are re-authorised server-side — combining an out-of-scope filter simply
  yields an empty/scoped result, never other tenants' rows.
- **Auth:** admin APIs require the session cookie; state-changing calls require the
  CSRF header token. Public GETs are anonymous. No Bearer-token admin auth in R1.
- **Versioned `{success:true,data}` envelope was considered and rejected** in favour
  of plain resource bodies + the error envelope above (simpler client typing).
- **Idempotency:** `Idempotency-Key` header supported on donation creation and
  (future) payment callbacks; stored unique ⇒ replay returns the original result.
- **Caching:** public GETs send `Cache-Control` + ETag; admin finance responses
  are `no-store`.

## 2. Platform (Phase 1)

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /health/live` | none | Process liveness |
| `GET /health/ready` | none | DB (+Redis) readiness |

## 3. Identity & users (Phase 2)

`POST /auth/login` (rate-limited) `POST /auth/logout` `POST /auth/password-reset/request`
`POST /auth/password-reset/confirm` `GET /auth/me` `POST /auth/mfa/enable|verify|disable`
`GET/POST /users` `GET/PATCH /users/:id` `PUT /users/:id/grants` (replace-set, audited)
`GET /permissions/catalogue` (static resource×action×scope definitions for the UI;
visibility of the catalogue itself is UX, enforcement is per-endpoint).

## 4. Campaigns (Phase 3)

Public: `GET /public/campaigns?locale&category&…` `GET /public/campaigns/:slug?locale`
`GET /public/categories?locale` (ordered, active only, with up-to-4 preview cards per
FR-A3 — actually implemented as categories + campaigns queries composed by web;
final shape pinned Phase 6).
Admin (each behind its grant): `CRUD /admin/campaign-categories`,
`CRUD /admin/campaign-series`, `CRUD /admin/campaigns`, `POST /admin/campaigns/:id/publish|archive`,
`GET /admin/campaigns/:id/financial-summary` (computed, scoped).

## 5. Finance (Phase 4)

Admin: `GET/POST /admin/donations` (filters per FR-C6: date range, campaign ids,
category, amount min/max, type, status, settlement, phone — phone filter matches
normalised number, results masked by default),
`POST /admin/donations/manual`, `POST /admin/donations/:id/adjustments`
(reversal/adjustment), `GET/POST /admin/expenses`,
`POST /admin/expenses/:id/approve|reject`,
`GET /admin/campaigns/:id/financial-file` (donations+expenses+balance+documents+audit),
`POST/GET /admin/campaigns/:id/documents` (+ `GET …/documents/:docId/download`),
`GET /admin/financial-reports/aggregates` (charts series, scoped),
`GET /admin/exports/donations.xlsx|.csv`, `GET /admin/exports/expenses…`,
`GET /admin/exports/campaign/:id.pdf` (all: `export` grant + audit + limits).
Public donation: `POST /public/donations` → creates `pending` only in R1
(`payments_enabled=false`); response states this honestly to the client.
Payment-adapter interface (no HTTP in R1): `initiate()`, `handleCallback()`,
`verify()` behind `PaymentProvider` — contract frozen Phase 4.

## 6. CMS (Phase 5)

Admin: `CRUD /admin/news` (+ `publish/schedule/trash/restore`), `CRUD /admin/pages`,
`CRUD /admin/slider-items` (order/window/enable), `CRUD /admin/public-reports`
(+ prepared→approve→publish workflow endpoints), `POST /admin/media/uploads`,
`GET /admin/media`, `GET/PATCH /admin/settings`, homepage composition is settings +
slider items + published news (no bespoke endpoint needed).
Public: `GET /public/slider?locale`, `GET /public/news?locale&page`,
`GET /public/news/:slug?locale`, `GET /public/reports?locale`,
`GET /public/reports/:slug?locale`, `GET /public/pages/:slug?locale`.

## 7. i18n (Phase 6)

`GET /admin/translations/:resource/:id` (all locales + statuses),
`PATCH /admin/translations/:resource/:id/:locale` (sets manual lock),
`POST /admin/translations/:resource/:id/auto-translate` (skips locked rows; requires
`translations:update`; force-overwrite is a separate audited action/permission).

## 8. Dashboard (Phase 5/6 admin shell)

`GET /admin/dashboard/summary` — one scoped payload: campaign/donation/expense
stats, chart series, recent activity, recent campaigns, notifications placeholder
(in-app list from audit + scheduled-publish events; push/email out of R1 scope).
Every number inside is computed with the caller's scope fragment (PERMISSIONS §3).

## 9. Contract-testing rule

Every endpoint above ships (in its phase) with: schema validation tests, an
unauthenticated test, an out-of-scope test, and a happy-path integration test
( TESTING.md ). The catalogue grows only with those tests.
