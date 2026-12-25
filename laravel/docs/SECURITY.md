# Security guide

## Controls (built-in Laravel mechanisms first)

| Control | Implementation |
|---|---|
| Passwords | Argon2id (`Hash`), minimum 8 chars; password-reset tokens hashed, 30-min expiry, reset invalidates all sessions |
| Sessions | database driver, HttpOnly + SameSite=Lax cookies, idle timeout 8h, absolute 12h, regeneration on login/MFA, invalidation on logout |
| CSRF | framework tokens on all web POSTs; JSON API read-only except signed payment callback |
| XSS | Blade `{{ }}` escaping + `SanitizeService` allow-list on all rich-text writes (scripts, handlers, `javascript:` hrefs stripped; `<iframe>` dropped entirely since no trusted embeds exist) |
| SQLi | Eloquent parameter binding everywhere; no raw interpolation of user input |
| AuthZ | deny-by-default scoped grants (`permission_grants`), super-admin break-glass (audited); two-step visibility: unreadable → 404, readable-not-writable → 403 |
| Rate limiting | login 5/min per email+IP (dummy-hash compare prevents account-existence timing oracle), password reset by IP, public forms throttled, API 60/min per IP |
| MFA | TOTP (RFC 4226/6238, ±1 step window, replay guard via cache lock), 8 hashed single-use backup codes, secrets AES-256-GCM encrypted with `APP_KEY` |
| Uploads | magic-byte MIME detection, 10 MB cap, GD re-encode (polyglot neutralisation), SVG rejected, UUID file names, public/private disk split; private files served only via authorised controller |
| Headers | CSP, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` (middleware) + HSTS on HTTPS; `X-Powered-By` removed at web-server level (see INSTALL_CPANEL) |
| Audit | all admin mutations + logins logged with actor snapshot; metadata redacted (passwords, tokens, secrets, phone/email patterns masked) |
| Secrets | `.env` only (git-ignored); gateway/AI keys server-side; `APP_KEY` rotation invalidates sessions/encrypted secrets — rotate deliberately |
| Errors | generic error pages; exceptions never render internals (stack traces only in `storage/logs` when `APP_DEBUG=false`) |

## Roles & permissions

The permission catalogue mirrors the original build (`docs/PERMISSIONS.md`):
15 resources × actions, scopes global/series/category/campaign. Only
`users:manage_permissions` holders can grant rights, super-admin can never be
self-granted via UI rotation, and sensitive exports require
`donations:read_sensitive` (phones/emails masked otherwise).

## Operational checklist

- [ ] `APP_DEBUG=false`, `APP_ENV=production`, HTTPS forced
- [ ] Strong `SEED_ADMIN_PASSWORD`, changed after first login
- [ ] MFA enabled for every admin account (Profile → MFA setup)
- [ ] `.env`, `vendor/`, `storage/` never web-accessible (root `.htaccess` guard)
- [ ] Nightly backup cron enabled; restore tested once (BACKUP.md)
- [ ] PHP/host patches kept current; `composer audit` run periodically
