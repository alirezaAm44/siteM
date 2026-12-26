# SECURITY — Miandar Khedmat

## 1. Scope & honesty boundary

This document describes controls **by phase**. Phase 0 implements nothing; each
control is claimed only when its phase's tests pass (TESTING.md). No independent
penetration test is performed by this project — recommended before public launch
with real donations, and stated as such in every phase report. "Production-ready"
is never claimed without the Phase-8 automated checks actually executed.

## 2. Threat model (summary)

Assets: money records, donor PII (phone), credentials/sessions, private financial
documents, CMS content integrity, admin privileges.
Adversaries: unauthenticated internet attacker; malicious/curious low-privilege
admin (cross-campaign snooping — a *primary* threat per brief); compromised admin
account; payment-callback forgery (future).
STRIDE highlights: spoofing → sessions+MFA+throttling; tampering → audit+adjustments,
no silent finance edits; information disclosure → query-level scoping, private
storage, masked PII; elevation → deny-by-default grants, last-super-admin guard;
DoS → rate limits, export limits, Nginx limits; repudiation → append-only audit log.

## 3. Authentication (Phase 2)

- Passwords: **Argon2id** (memory/time parameters per OWASP cheat-sheet at
  implementation; rehash-on-login if params are raised later). No plaintext anywhere, ever.
- Sessions: opaque random id in `HttpOnly; Secure; SameSite=Lax` cookie; only a
  hash stored server-side (`sessions.token_hash`); absolute + idle expiry;
  logout/disable revokes server-side instantly. Cookie domain/path hardened; session id rotates on login and privilege change.
- Login throttling: per-account + per-IP counters (Redis with DB fallback), exponential backoff/lockout, generic error messages (no user-enumeration), attempts logged.
- Password reset: single-use, short-TTL, hashed token delivered out-of-band (email provider is a Phase-2 decision; until then the *architecture* + admin-mediated reset exists — the gap is reported, not hidden).
- MFA: TOTP (RFC 6238) with encrypted-at-rest secret + recovery codes; enrolment and enforcement policy per OQ-05 (recommended: mandatory for super-admins, optional-but-prompted for finance approvers). Designed Phase 2, enforced in UI+API alike.

## 4. Authorisation

PERMISSIONS.md is normative. Server-side only; scope fragments injected into
queries (lists, aggregates, exports, downloads). Document downloads pass the same
resolver as the parent campaign's finance scope. Denied single-record finance
access ⇒ 404 + audit (no existence oracle).

## 5. Input, output & injection safety (Phases 1–5)

- All request bodies/query validated with schemas (Fastify JSON Schema/Zod) at the
  route edge; unknown fields rejected where strictness helps; Prisma parameterised
  queries exclusively (no string-built SQL outside reviewed repositories).
- Rich text: server-side allow-list sanitisation on write (TipTap output still
  treated as hostile) and defence-in-depth on render; `javascript:`/event-handler
  vectors stripped; tables/images constrained to policy.
- Security headers (Nginx + app): CSP (no inline-script creep; tuned for Next.js
  nonce/hash strategy in Phase 6), `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS in production, frame restrictions (`frame-ancestors`).
- CSRF: `SameSite=Lax` + synchroniser token on state-changing admin API calls
  (cookie-authenticated); public donation POST is unauthenticated ⇒ additionally
  rate-limited + honeypot/origin checks designed in Phase 4 (final design there).

## 6. Financial integrity (Phase 4)

- Money = integer minor units + currency; no float path exists in code review checklist.
- Append-only finance: corrections are `financial_adjustments`; DB grants used by
  the app role deny DELETE on finance tables where feasible (still defence-in-depth
  behind the service layer).
- Payment callbacks (future): verify signature/server-side with the provider,
  idempotency key + unique transaction constraint, replay = no-op; frontend
  redirects never confirm anything. `payment_attempts` stores a hash of the raw
  callback for forensics, never secrets.
- Maker/checker: expense approval and public-report publishing can require a
  different user than the creator (configurable switch, default ON for reports).

## 7. File uploads & private documents (Phases 2/5)

- Allow-listed MIME by magic bytes (not extension alone), size caps, image
  re-encode + metadata strip (EXIF), random storage names, no execute bits,
  private volume mounted only into the API container.
- Financial documents: **no public URL exists.** Download = `GET /api/v1/.../documents/:id/download`
  → session + scope check → stream bytes + `Content-Disposition: attachment` + audit row.
  Guessed ids behave as 404. Public media served read-only with safe content-type/cache headers.

## 8. Secrets, logging, privacy (Phase 1 foundation)

- Secrets only via env (`.env` on server, never committed; `.env.example` carries
  placeholders). Boot fails fast listing *missing names*, never values.
- Logs: structured, secret/PII redaction layer (passwords, tokens, phone numbers,
  card-ish strings); audit `metadata_json` passes the same redactor. Donor phone
  masked by default in every admin list/export view (§PERMISSIONS).
- Backups are sensitive too: encrypted at rest where the OS/tooling allows, access
  restricted, restore tested (DEPLOYMENT.md).

## 9. Transport & platform (Phase 8 hardening)

HTTPS everywhere (HSTS), TLS termination at Nginx with auto-renewed certs;
containers run non-root with read-only filesystems where feasible, dropped
capabilities, no public DB/Redis ports; dependency audit (`npm audit` + lockfile
review) in CI per release; images rebuilt from pinned bases.

## 10. Testing & assurance

Automated: authN/Z boundary suite (E1–E10 in PERMISSIONS.md), IDOR probes,
unauthenticated-endpoint scans, upload-abuse cases, header checks, dependency
audit. Manual review checklist per phase report. **Not performed:** external
penetration test, formal SOC/ISO audit — both recommended pre-launch, neither
claimed. Residual risks are listed in each phase report §G, never minimised.


## 11. Phase 8 addendum (2026-12-24)

- **Implemented:** API baseline response headers (nosniff, no-referrer,
  `no-store` on admin/auth/payment surfaces) verified by tests; web baseline
  headers via Next config (nosniff, referrer-policy, frame protection,
  permissions-policy) verified live; production nginx with TLS/HSTS/CSP and
  edge rate limits (`nginx/prod.conf`); hardened prod Compose (no db/redis
  ports, read-only filesystems, cap-drop, resource/log limits); dangerous-
  pattern scan clean (no `eval`/`child_process`/`new Function` in app code;
  `dangerouslySetInnerHTML` confined to API-sanitised CMS bodies).
- **Dependency audit (npm audit, 2026-12-24):** 12 advisories remain after
  patching the one runtime-relevant high (drizzle-orm SQL-identifier escaping,
  fixed in 0.45.4; schema generation verified drift-free). Residuals :
  vitest/tinypool criticals and esbuild/drizzle-kit moderates are dev-only
  tooling absent from runtime images; exceljs/unzipper high affects XLSX
  *reading* paths — this app only generates workbooks; postcss (via Next) is
  build-time CSS processing of first-party stylesheets. Upgrade path tracked:
  vitest 4, exceljs successor/unzipper fix, Next with patched postcss — none
  block R1 given the exposure analysis, all recorded here rather than hidden.
- **Still required on the target host:** first-boot smoke (§9 runbook),
  certificate issuance, backup/restore drill with timings, and an external
  penetration test before public launch (recommended, not performed, never
  claimed).
