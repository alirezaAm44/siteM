# DESIGN_SYSTEM — Miandar Khedmat

Source of truth for visual direction: the client-supplied homepage mock
(`assets/reference/homepage-mock.png`, 1024×1536) and logo
(`assets/reference/logo-original.jpg`). Extracted below faithfully; divergences
from the later brief text are flagged, not silently resolved.

## 1. What the mock specifies (observed)

- **Top utility bar:** language switcher right-aligned in RTL start position
  (فارسی 🇮🇷 · العربية · English 🇬🇧) and the slogan «با هم، برای مهربانی بیشتر» with a heart icon.
- **Header:** logo + wordmark «میان‌دار خدمت» + tagline «همراه مهربانی، برای زندگی بهتر»
  at the inline-start; nav centre (صفحه اصلی، پویش‌ها، اخبار، گزارش‌ها، درباره ما، ارتباط با ما),
  active item underlined in green; search icon at the far end; large red pill CTA «حمایت مالی ♥».
- **Hero slider:** full-bleed photography (hands holding a red heart, green bokeh),
  huge green headline «میان‌دار خدمت», sub-headline «همراه مهربانی، برای زندگی بهتر»,
  thin red rule, short supporting text, outlined pill «مشاهده همه اخبار», round
  prev/next chevron buttons at both edges.
- **Latest-news ticker:** light bar under the hero — red pill «آخرین خبر 🔊», headline
  text, divider, «مشاهده جزئیات ←» link at the opposite end.
- **Active campaigns («پویش های فعال» + leaf icon):** section title centred with
  hairline rules either side. First (inline-start) a pale-green category intro panel
  (gift+heart icon, «حمایت از خانواده‌های نیازمند», one-line description, outlined
  «مشاهده همه پویش‌ها ←» button), then campaign cards: photo, green «پویش فعال» badge,
  title, location pin + province, green progress bar, «۲۵٪ تا پایان ۱۰ اسفند ۱۴۰۵ 🕐»,
  full-width red «مشاهده جزئیات» button. Carousel dots + edge chevrons.
- **Latest reports («گزارش های اخیر»):** three image cards (photo top, title,
  one-line summary, green «مشاهده گزارش ←») — matches FR-A6.
- **Footer:** deep-green wave-curve top edge, social icons (send/Instagram/LinkedIn/
  YouTube/globe), centre slogan «با مهربانی، دنیایی روشن‌تر بسازیم… ♥», quick links
  (درباره ما | پویش‌ها | اخبار | ارتباط با ما), bottom row: shield icon «امنیت و حریم خصوصی»
  and «© ۱۴۰۵ - میان‌دار خدمت. تمامی حقوق محفوظ است.»

## 2. Brand conflict — OPEN (OQ-02)

The supplied **logo** (hand + dove forming a heart) uses **teal `#4DB6C6`-ish** and
**magenta-red `#E91E53`-ish** on white, inside a teal ring. The **mock site** uses
no teal at all: greens + a pure red. These cannot both be the primary palette.
**Provisional decision (ADR-0008):** the mock palette governs the website (the mock
is the approved layout reference); the logo file is preserved unmodified as the
organisation's mark. Before Phase 6 the client must confirm: recolour the logo to
the site palette, adopt teal+magenta as the site palette (redesigning the mock), or
keep both (logo colours appear only inside the logo itself). The design tokens
below therefore name colours semantically (`--brand`, `--accent`, …) so the swap is a token change, not a rewrite.

## 3. Colour tokens (from mock, to be sampled precisely in Phase 6)

| Token | Value (approx.) | Use |
|---|---|---|
| `--brand` (primary green) | `#12805C`–`#0E7A3E` | Headlines, active nav, progress bars, badges, links |
| `--brand-dark` (footer) | `#063B28`–`#06402B` | Footer background, deep accents |
| `--accent` (CTA red) | `#E11D2E`–`#ED1E24` | Donate/«مشاهده جزئیات» buttons, ticker pill, hero rule |
| `--accent-soft` | `#FDECEF` | Hover/soft surfaces |
| `--surface-mint` | `#EAF6EE` | Category intro panel background |
| `--ink` | `#14301F`/`#1A1A1A` | Body text |
| `--muted` | `#5F6F65` | Secondary text, dates |
| `--line` | `#DCE5DD` | Hairlines, card borders |
| `--bg` | `#FFFFFF` (sections alternate `#F7FAF7`) | Page |

Contrast: white on `--accent` and `--brand` must be verified ≥4.5:1 for normal text
in Phase 6 (red buttons carry bold white labels — test, don't assume); body text on
white/mint likewise. Focus-visible outlines use `--brand` 2px offset.

## 4. Typography & locale rules

- fa/ar: **Vazirmatn** (variable, OFL) primary; en: **Inter** or system stack with
  Vazirmatn fallback for brand words. Self-hosted fonts (no third-party CDN dependency at runtime).
- Scale (rem): display hero 2.5–3.5 (bold, `--brand`), h1 2, h2 section titles 1.625
  bold `--ink` (mock renders them near-black with a green icon accent), body 1, small 0.875.
- Numbers/dates: fa uses Persian digits + **Jalali** calendar («۱۰ اسفند ۱۴۰۵»);
  ar uses Arabic-Indic digits + Gregorian (Hijri optional — OQ captured in Phase 6);
  en uses Latin digits + Gregorian. Percentages in mock («۲۵٪») follow the same rule.
- Prices: grouped thousands, currency label per OQ-01; storage stays integer minor units.

## 5. Layout & RTL/LTR contract

- `<html dir>` and `lang` switch per locale: fa/ar ⇒ `rtl`, en ⇒ `ltr`.
- **Logical properties only** in CSS (`margin-inline-*`, `padding-inline-*`,
  `inset-inline-*`, `text-align:start`, flex/grid auto-direction). Physical
  left/right allowed solely for intentionally asymmetric art (hero photo crop).
- Homepage per brief §Phase-6 (supersedes mock pixel details where they differ):
  header → slider → ticker → **one full-width row per category** (intro panel at
  inline-start = right in RTL, up to 4 cards, horizontal scroll region after that)
  → reports row → footer. The mock's single category row + dots is the first instance of this pattern.
- Container max ~1280px, gutters 16/24px; campaign cards ~270px wide, radius 16px,
  soft shadow, photo 4:3, badge overlaid top-inline-start.
- Breakpoints: ≤640 (single column, slider arrows ≥44px touch), ≤1024 (2 cards),
  >1024 (pattern above). Admin is desktop-first responsive (tables scroll, filters collapse).

## 6. Component inventory (Phase 6 builds these; admin mirrors generically)

Header/nav+language switcher, donate CTA, hero slider, news ticker, section title
(with side rules), category intro panel, campaign card (badge/progress/meta/button),
carousel controls+dots, report card, page hero for inner pages, footer (wave divider
as inline SVG), breadcrumbs. Admin: Persian-first shell, sidebar by permission,
data tables w/ filters+column chooser+export menu, forms w/ inline errors, TipTap
editor toolbar, media picker, permission-matrix editor, dashboard stat cards+charts.

Icons: inline SVG set (heart, leaf, gift, pin, clock, search, chevrons, shield,
socials) — stroke style consistent with mock; no emoji in UI (mock's 🔊/🕐 are artwork, replaced by icons).

## 7. Motion & accessibility

Restrained transitions (150–250ms, ease-out), slider autoplay pausable & respects
`prefers-reduced-motion`, visible focus states everywhere, targets ≥44px, alt text
required for content images (CMS field), heading order logical, skip-link on public
site, colour never the sole carrier of meaning (progress shows % text too).
