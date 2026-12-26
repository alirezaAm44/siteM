# Feature parity — original build vs. Laravel edition

Legend: ✅ implemented · ◐ partial/by design · ⏳ interface-only (needs credentials)

| # | Feature | Original (Node/Next.js) | Laravel edition | Notes |
|---|---|---|---|---|
| 1 | Trilingual fa/ar/en, RTL/LTR | ✅ | ✅ | locale-prefixed routes, logical CSS props |
| 2 | Home (hero slider, ticker, stats, featured, latest news) | ✅ | ✅ | Blade + vanilla JS slideshow |
| 3 | Campaign list/detail + donate | ✅ | ✅ | presets/custom, idempotency key |
| 4 | News, pages, search, contact | ✅ | ✅ | honeypot + throttles |
| 5 | Public financial reports | ✅ | ✅ | maker-checker + totals snapshot |
| 6 | Online donation (gateway) | interface | ⏳ interface | `null`/`hmac` drivers; real gateway needs credentials (PAYMENTS.md) |
| 7 | Manual donations (admin) | ✅ | ✅ | + sensitive-field masking |
| 8 | Expenses (maker-checker) | ✅ | ✅ | self-approve blocked |
| 9 | Financial adjustments | ✅ | ✅ | signed amounts, reason required |
| 10 | Categories & series | ✅ | ✅ | company fallback: fa→en→ar; global-scope note in UI |
| 11 | Slider management | ✅ | ✅ | |
| 12 | Media library (public/private) | ✅ | ✅ | magic-byte + GD re-encode; SVG rejected |
| 13 | Campaign documents (private) | ✅ | ✅ | via media attach, policy-gated download |
| 14 | Users & scoped grants | ✅ | ✅ | same catalogue/scopes |
| 15 | MFA/TOTP + backup codes | ✅ | ✅ | replay guard |
| 16 | Sessions, password reset | ✅ | ✅ | 30-min tokens, global invalidation |
| 17 | Content translations tabs | ✅ | ✅ | statuses + manual lock |
| 18 | AI translation jobs | ✅ | ◐ | provider interface; needs API key (TRANSLATION_API.md) |
| 19 | Exports CSV/XLSX/PDF | ✅ | ✅ | sensitive masking parity |
| 20 | Audit log + export | ✅ | ✅ | redaction parity |
| 21 | Saved filters | ✅ | ✅ | |
| 22 | Settings (localized) | ✅ | ✅ | same keys |
| 23 | Contact inbox | ✅ | ✅ | |
| 24 | Public JSON API | ✅ | ✅ | same paths/shapes (`/api/v1/public/…`) |
| 25 | Payment callback API | ✅ | ✅ | signed verify; browser-return never confirms |
| 26 | Jalali dates & money format | ✅ | ✅ | `Jalali`/`Money` supports |
| 27 | `financial_reports` separate entity | ✅ (drafts) | ◐ merged | internal drafts = unpublished `public_reports`; `financial_reports:*` grants aliased in policy |

## Deliberate differences

1. **Single public-reports entity** (row 27) simplifies the model; publish
   workflow and permissions are equivalent.
2. **No Next.js/React, no Node build step** — static committed CSS/JS.
3. **Database sessions/cache, sync queue** — no Redis/workers needed on shared hosting.
4. **SVG uploads rejected** (security); convert to PNG/WebP instead.
