# PHASE 8 REPORT — Security Hardening & Deployment (FINAL PHASE)

**Status: COMPLETE within sandbox-verifiable scope (test-gated).** Date: 2026-12-24 · Base: `d873c4c` (Phase 7)

## A. Summary
The final hardening pass is implemented and verified wherever the sandbox permits: API and web baseline security headers (tested + live-verified), a production nginx server block (TLS/HSTS/CSP/edge rate-limits), a hardened production Compose override (no published db/redis ports, production env, read-only filesystems, dropped capabilities, limits, log rotation), a dependency audit with the one runtime-relevant high fixed (drizzle-orm 0.44.7 → 0.45.4, schema-generation verified drift-free), a dangerous-pattern code scan, and a complete first-boot production runbook. **Explicitly NOT executed** (no Docker/PostgreSQL/TLS issuance possible in this sandbox): image builds, `docker compose up`, certificate issuance, and the backup/restore drill on a real host — these are the client's/server's first-boot steps, sequenced precisely in `docs/DEPLOYMENT.md` §9. Nothing in this report claims otherwise.

## B. Implemented features
- **API response hardening** (`src/server.ts` onSend hook): `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` on every response; `Cache-Control: no-store` on `/api/v1/admin/*`, `/api/v1/auth/*`, `/api/v1/payments*` (existing explicit headers — e.g. finance download `no-store`, public media immutable caching — are never overwritten).
- **Web baseline headers** (`next.config.ts` `headers()`): nosniff, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` — applied even when the standalone server is exposed directly. CSP/HSTS are enforced at the production nginx (documented choice; live-verified emission on public and admin routes).
- **Production nginx** (`nginx/prod.conf`): HTTP→HTTPS redirect; TLS 1.2/1.3 with HSTS (2y, includeSubDomains, preload), CSP (`default-src 'self'` with documented `'unsafe-inline'` allowance for Next hydration), frame/permissions policies; edge rate limits (auth 10/min burst 5; API 120/min burst 40) in front of the API's own throttling; connection cap; 10 MB body limit matching the API upload cap; gzip. Brace/directive structural check passed; `nginx -t` not executable here (no nginx binary) — flagged for first-boot.
- **Hardened prod Compose** (`docker-compose.prod.yml`): db/redis ports removed via `!override`; api/web get `NODE_ENV=production`, `COOKIE_SECURE=true`, `cap_drop: ALL`, `no-new-privileges`, read-only root FS with bounded `/tmp` tmpfs (validate at first boot; runbook says how), CPU/memory limits, 10m×3 log rotation; nginx mounts `prod.conf` + `./nginx/certs` (placeholder dir committed, certs never committed). Dev and prod files structurally parsed (prod requires stripping `!override` for generic parsers — by design; real `docker compose config` is a first-boot step).
- **Dependency audit remediation:** full `npm audit` executed. Runtime-relevant fix applied: **drizzle-orm 0.44.7 → 0.45.4** (GHSA-gpj5-g38j-94v9 SQL-identifier escaping); `drizzle-kit generate` afterwards reports *“No schema changes”* (zero drift). Remaining 12 advisories documented with exposure analysis in SECURITY.md §11: vitest/tinypool criticals + esbuild/drizzle-kit moderates are dev-only (absent from runtime images — API image prunes devDependencies, web runtime stage copies only standalone output); exceljs/unzipper high affects archive *reading* (this app only generates XLSX); postcss high is build-time processing of first-party CSS. Upgrade paths (vitest 4, exceljs/unzipper fix, Next/postcss) recorded, not hidden. (npm `overrides` were tried for unzipper/tinypool/postcss and reverted: npm produced an invalid tree — the clean tree + documented residuals are the honest state.)
- **Code scan:** no `eval`, `child_process`, `execSync`, or `new Function` anywhere in app code; `dangerouslySetInnerHTML` confined to the four CMS-body renders whose content is sanitised server-side at write time.
- **Docs:** `DEPLOYMENT.md` §9 production runbook (first-boot sequence, certbot, smoke checklist, drill, URL-safe password warning); `SECURITY.md` §11 Phase-8 addendum; `README.md` status refreshed (Phases 0–8, 100 tests, ZIP list).

## C. Files
New: `nginx/prod.conf`, `nginx/certs/.gitkeep`. Updated: `apps/api/src/server.ts` (headers hook), `apps/api/test/health.test.ts` (+1 header test), `apps/web/next.config.ts` (baseline headers), `docker-compose.prod.yml` (hardening), `apps/api/package.json` + `package-lock.json` (drizzle-orm 0.45.4), `docs/DEPLOYMENT.md`, `docs/SECURITY.md`, `README.md`.

## D. Database changes
None. (drizzle-kit generation re-verified drift-free after the ORM bump; migrations 0000–0003 unchanged.)

## E. Tests executed
- Full suite: **100 passed, 0 failed** (12 files) — includes the new Phase-8 header test (`/health/live` carries nosniff + no-referrer) within the domain suites (auth throttling/cookie flags, finance maker-checker, CMS gates, journey) all re-verified after the drizzle bump.
- Strict typecheck ✅; API build ✅; web production build ✅.
- Live header smoke: production web served `/fa` and `/admin/login` (API intentionally unreachable) — all four baseline headers present with exact values on both routes ✅.
- Compose validation: dev compose + tag-stripped prod compose parse with all services/env/ports as intended ✅ (real `docker compose config` NOT executed — no Docker).
- nginx structural check: balanced braces, required directives present ✅ (`nginx -t` NOT executed — no nginx binary).
- `npm audit`: executed; 1 runtime high fixed (above), 12 documented residuals.
- **NOT executed (explicit):** `docker build`/`docker compose up`, PostgreSQL-native run, certbot/TLS issuance, backup/restore drill round-trip, external penetration test.

## F. Known issues
- `read_only: true` + tmpfs hardening is reasoned but first-boot-unverified; the runbook instructs validating smoke at first boot and dropping `read_only` per-service (with reason recorded) if anything unexpected needs a writable path.
- CSP allows `'unsafe-inline'` for script/style (Next hydration without nonces); tightening via a nonce pipeline is future work, recorded in `nginx/prod.conf`.
- HSTS `preload` is set in nginx; submitting the domain to the preload list is a client decision (irreversible-ish) — left to the operator.
- Residual advisories (§B) remain until upstream fixes land in-range or majors are adopted; exposure analysis says none are reachable in the deployed runtime paths used by this app today.

## G. Security
Phase 8 closes the header/CSP/edge-limit/container-hardening layer on top of the application controls proven in Phases 2–7 (scoped authorization at SQL level, maker-checker finance/reports, private-document streaming, upload magic-byte checks, CSRF + throttling, audit logging). Secrets hygiene re-verified: `.env.example` placeholders only, ZIP excluded `.env`/`node_modules` (scan in §I), certs directory ships empty (`.gitkeep`) by design.

## H. Deployment status
Deployment *configuration* is production-shaped and audited; deployment *execution* on the target VPS (domain OQ-06) follows `docs/DEPLOYMENT.md` §9 verbatim. This closes the nine-phase master prompt: Phases 0–8 all delivered with reports A–K and verified ZIPs.

## I. Deliverable
`deliverables/MiandarKhedmat_Phase8.zip` (verified; hash in delivery message).

## J. Next steps (post-master-prompt, client-driven)
1. Provide VPS/domain (OQ-06) → execute §9 first-boot sequence; record drill timings.
2. Answer standing questions: ADR-0012 ratification, OQ-01 IRR confirm, OQ-02 brand palette, OQ-05 MFA enforcement.
3. Choose payment gateway (OQ-04) and MT vendor (OQ-03) to activate the ready interfaces.
4. External penetration test before public launch (recommended in SECURITY.md §10).

## K. Approval
Master prompt complete: Phases 0–8 delivered sequentially, each test-gated (final gate: 100/100 tests, typecheck + both builds green, headers live-verified, audit executed with residuals documented). Remaining items are host/client decisions listed above — none are silently claimed as done.
