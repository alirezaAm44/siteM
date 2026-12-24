import Link from "next/link";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { settingText, type PublicSettings } from "../../lib/server-api";
import LanguageSwitcher from "./LanguageSwitcher";

/** Public header (utility bar + brand + nav + donate CTA), per mock. */
export default function Header({
  locale,
  settings,
}: {
  locale: Locale;
  settings: PublicSettings | null;
}) {
  const t = pubMessages(locale);
  const siteName = settingText(settings, "siteName") ?? t.siteNameDefault;
  const tagline = settingText(settings, "tagline") ?? t.taglineDefault;
  const slogan = settingText(settings, "heroSlogan") ?? t.heroSloganDefault;

  const links = [
    { href: `/${locale}`, label: t.navHome },
    { href: `/${locale}/campaigns`, label: t.navCampaigns },
    { href: `/${locale}/news`, label: t.navNews },
    { href: `/${locale}/reports`, label: t.navReports },
    { href: `/${locale}/pages/about-us`, label: t.navAbout },
    { href: `/${locale}/contact`, label: t.navContact },
  ];

  return (
    <header className="site-header">
      <div className="utility-bar">
        <span className="utility-slogan">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path fill="currentColor" d="M12 21s-7.5-4.6-10-9C.4 8.9 2.3 5 5.8 5c2 0 3.4 1.1 4.2 2.3h4C15 6.1 16.4 5 18.4 5c3.5 0 5.4 3.9 3.8 7-2.5 4.4-10 9-10 9z" transform="scale(.85) translate(2 1.5)" />
          </svg>
          {slogan}
        </span>
        <LanguageSwitcher locale={locale} />
      </div>
      <div className="header-row">
        <Link href={`/${locale}`} className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt={siteName} className="brand-logo" />
          <span className="brand-text">
            <span className="brand-name">{siteName}</span>
            <span className="brand-tagline">{tagline}</span>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="nav-link">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link href={`/${locale}/campaigns`} className="icon-btn" aria-label={t.searchButton}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>
          <Link href={`/${locale}/campaigns`} className="btn-donate btn-donate-sm">
            {t.donateCta} ♥
          </Link>
        </div>
      </div>
    </header>
  );
}
