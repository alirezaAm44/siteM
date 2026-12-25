# UI Refinement Report — public website fidelity pass

Date: 2026-12-25. Scope: **public website only** (`apps/web`). No backend,
database, financial or permission logic was modified. The approved desktop
reference is the source of truth; the previous Phase-6 homepage was rebuilt
to match it section by section.

## Corrections applied

1. **Statistics strip removed completely** (desktop + mobile). The campaigns
   section now follows the news ticker directly; no replacement component.
2. **Single campaign heading** «پویش‌های فعال», centred, with the small green
   sprouting-leaf icon and two thin, short, balanced green lines. Category
   names no longer appear as section headings — they live only inside their
   category introduction panels.
3. **Header rebuilt to the reference**: utility bar (hero slogan with heart +
   فارسی / العربية / English with a distinct active pill), brand with the
   official logo (`public/logo-myandar.jpg`), six-item desktop nav with
   active underline, search icon, red donate CTA.
4. **Hero slider**: full-bleed media with the dark gradient anchored at the
   inline-start side, bold headline, short red rule, summary, outlined pill
   button, round edge arrows (desktop only). Autoplay pauses on hover/focus,
   disabled under `prefers-reduced-motion`; touch swipe on mobile/tablet.
   Without imagery it degrades to the deep-green composition at a stable
   height — never a broken image.
5. **News ticker**: compact bar directly under the hero — red «آخرین خبرها»
   pill, centred headline (truncates cleanly), details link.
6. **Desktop campaigns**: one full-width row per category — mint introduction
   panel on the **right** (gift-with-heart icon, title, short description,
   view-all button), campaign cards on the left (up to four visible,
   horizontal scroll with arrows/dots when more). Cards: 4:3 media, status
   badge, title, location, green progress bar, «{pct}% تا پایان {date}»
   meta line, full-width red details button; equal heights per rail.
7. **Reports rebuilt**: light-grey section background, centred heading with
   document icon and green lines, capped 360px cards (16:10 media) — never
   one full-width stretched card; single report is centred.
8. **Footer reproduced exactly**: deep forest-green, curved upper boundary
   with the red swoosh, slogan with outline heart, quick links, social
   icons (only https URLs from settings), horizontal separator, shield +
   «امنیت و حریم خصوصی», copyright row. Identical content/colors on mobile.
9. **Mobile is a designed experience**: hamburger (≤1024px) opening an RTL
   dropdown drawer with all six links + language switcher; closes on link
   tap, backdrop/outside tap and Escape (focus returns is handled by the
   toggle), `aria-expanded`/`aria-controls`/`aria-label` set. Compact hero
   (arrows hidden, swipe instead), truncating ticker, compact stacked intro
   panel per category followed by a **horizontal scroll-snap carousel** —
   one full card plus a peek of the next, never vertically stacked. Reports
   become compact single-column cards. Footer keeps wave, colors and all
   content with adapted spacing only.
10. **Responsive system**: deliberate tiers (≤380 / ≤480 / ≤640 / ≤768 /
    ≤1024 / desktop) using Grid/Flex, `clamp()`, logical properties
    (`margin-inline-*`, `inset-inline-*`, `padding-inline-*`). fa/ar are
    fully RTL (nav order, drawer side, carousel direction, icons flip via
    `[dir]` rules); en mirrors to LTR. Language labels are text (no emoji
    flag glyphs, which render as boxes on some platforms).

## Files changed

- `apps/web/src/app/[locale]/page.tsx` — homepage structure (no stats,
  brand heading, category rows, reports rebuild)
- `apps/web/src/app/globals.css` — public-site styles rebuilt
- `apps/web/src/components/site/Header.tsx`, `Footer.tsx`, `HeroSlider.tsx`,
  `LanguageSwitcher.tsx`, `CampaignCard.tsx` — rewritten
- `apps/web/src/components/site/CampaignRail.tsx` — new (desktop arrows/dots,
  mobile scroll-snap track semantics)
- `apps/web/src/lib/pub-i18n.ts` — added `progressEndLine`, `menuOpen`,
  `menuClose` (fa/ar/en)
- `apps/web/public/logo-myandar.jpg` — official logo supplied by the client
- `snapshot/` — regenerated `homepage-fa.html` + PNG captures at
  1440 / 768 / 390 / 320

Pixel-evidence screenshots were taken with headless Chromium against the
running app (demo API on :4100, production web build on :3000) and visually
compared with the approved reference; defects found (mobile overflow,
intro-panel squeeze, rail arrows with two cards, hero arrows overlapping
text on small screens, flag-glyph tofu) were fixed and re-screenshotted.

## Breakpoints tested (no horizontal overflow at any width)

320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920 (fa; plus en/ar at
390 and 1440) — `documentElement.scrollWidth == clientWidth` at every width.
Menu interaction probe at 390: opens with 6 links + `aria-expanded=true`,
Escape closes, link tap closes and navigates.

## Verification results

- `npm run typecheck` — clean (shared + api + web, strict)
- `npm test` — **100/100 pass** (12 files, unchanged suite)
- Web production build — pass (`API_INTERNAL_URL` baked, see DEPLOYMENT §7)
- Visual: desktop 1440, tablet 768, mobile 390, small mobile 320 screenshots
  in `snapshot/` compared against the approved reference

Honest limits: demo imagery in screenshots is generated placeholder art
(real deployments use uploaded campaign photography); Docker/PostgreSQL
host verification remains the Phase-8 first-boot step in
`docs/DEPLOYMENT.md` §9.

## Addendum (2026-12-25, second pass) — client-supplied HTML/CSS design

The client then supplied a complete static HTML/CSS homepage and asked for
the site to be rebuilt to match it exactly. The public homepage was rebuilt
again from that specification (same API data, same components):

- 1240px container; palette `#0a5c36 / #053b21 / #22a853 / #dc1f36`,
  body background `#f8faf9`; sticky header with soft shadow; top bar with
  slogan + text language switcher (English with globe icon, active locale
  in primary green).
- Hero 460px, gradient `90deg rgba(10,62,33,.92)→.72→rgba(0,0,0,.2)`,
  content block pushed by `margin-right:auto` (h2 900-weight, h3 subtitle
  `#e2f5ea`, outlined pill button), physical edge arrows; ≤900px hero is
  390px with a vertical gradient and centred text.
- News ticker on `#dbe6c9` with red pill badge, bordered centred headline
  and details link; stacks vertically at ≤900px.
- Section titles are icon + heading only (no divider lines in this design).
- Campaigns: five-column grid — featured category card first (mint,
  dark-outline button), then campaign cards (150px media, light-green
  badge, centred body, two-sided progress meta, red pill button); at
  ≤1100px the grid becomes a horizontal scroll-snap row including the
  featured card, with round dots.
- Reports: three-column grid, 190px media, 20px body padding; one column
  at ≤900px. Footer per the same CSS (60px wave with red swoosh,
  border-bottom separator, plain social icons).
- Mobile drawer is now the fixed 260px inline-start side drawer from the
  supplied CSS (full height, link separators, backdrop/Escape/link close).

Verified again against the running app: zero horizontal overflow at
320/360/375/390/414/430/768/1024/1100/1280/1440/1920 (fa; en/ar spot-checked
at 390/1440 with `dir` correct), menu open/close interactions exercised,
strict typecheck clean, 100/100 tests pass, production web build passes.
Screenshots in `snapshot/` were regenerated from this build.
