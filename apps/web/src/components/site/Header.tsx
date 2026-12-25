"use client";

/**
 * Public header per the approved reference (UI refinement):
 * utility bar (slogan + language switcher with flags), then brand +
 * navigation + search + red donate CTA. Below the desktop breakpoint
 * the links move into a hamburger drawer (RTL-aware, closes on link
 * click, outside click and Escape).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { settingText, type PublicSettings } from "../../lib/server-api";
import LanguageSwitcher from "./LanguageSwitcher";

function HeartIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 21s-7.5-4.6-10-9C.4 8.9 2.3 5 5.8 5c2 0 3.4 1.1 4.2 2.3h4C15 6.1 16.4 5 18.4 5c3.5 0 5.4 3.9 3.8 7-2.5 4.4-10 9-10 9z"
        transform="scale(.85) translate(2 1.5)"
      />
    </svg>
  );
}

export default function Header({
  locale,
  settings,
}: {
  locale: Locale;
  settings: PublicSettings | null;
}) {
  const t = pubMessages(locale);
  const pathname = usePathname() ?? `/${locale}`;
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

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
  const isActive = (href: string) =>
    href === `/${locale}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, closeMenu]);

  return (
    <header className="site-header">
      <div className="utility-bar">
        <span className="utility-slogan">
          {slogan}
          <HeartIcon size={15} />
        </span>
        <LanguageSwitcher locale={locale} />
      </div>

      <div className="header-row">
        <button
          ref={toggleRef}
          type="button"
          className="burger-btn"
          aria-label={menuOpen ? t.menuClose : t.menuOpen}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>

        <Link href={`/${locale}`} className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-myandar.jpg" alt={siteName} className="brand-logo" />
          <span className="brand-text">
            <span className="brand-name">{siteName}</span>
            <span className="brand-tagline">{tagline}</span>
          </span>
        </Link>

        <nav className="main-nav" aria-label="Main">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={isActive(l.href) ? "nav-link nav-link-active" : "nav-link"}
              aria-current={isActive(l.href) ? "page" : undefined}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link href={`/${locale}/campaigns`} className="icon-btn" aria-label={t.searchButton}>
            <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>
          <Link href={`/${locale}/campaigns`} className="btn-donate btn-donate-sm">
            {t.donateCta}
            <HeartIcon size={16} />
          </Link>
        </div>
      </div>

      {menuOpen ? (
        <>
          <button
            type="button"
            className="mobile-nav-backdrop"
            aria-label={t.menuClose}
            onClick={closeMenu}
          />
          <nav id="mobile-nav" className="mobile-nav" aria-label={t.menuOpen}>
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={isActive(l.href) ? "mobile-nav-link mobile-nav-link-active" : "mobile-nav-link"}
                aria-current={isActive(l.href) ? "page" : undefined}
                onClick={closeMenu}
              >
                {l.label}
              </Link>
            ))}
            <div className="mobile-nav-langs">
              <LanguageSwitcher locale={locale} />
            </div>
          </nav>
        </>
      ) : null}
    </header>
  );
}
