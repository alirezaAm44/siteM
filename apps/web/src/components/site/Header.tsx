"use client";

/**
 * Public header per the supplied design (HTML/CSS reference):
 * top bar (slogan + language switcher), sticky header with brand,
 * desktop nav with active underline, search + red pill donate CTA.
 * At the tablet/mobile breakpoint the nav moves into a fixed side
 * drawer (inline-start side) that closes on link tap, backdrop tap
 * and Escape.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { settingText, type PublicSettings } from "../../lib/server-api";
import LanguageSwitcher from "./LanguageSwitcher";

function HeartIcon({ size = 16, outline = false }: { size?: number; outline?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill={outline ? "none" : "currentColor"}
        stroke={outline ? "currentColor" : "none"}
        strokeWidth="1.8"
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
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen, closeMenu]);

  return (
    <>
      <div className="top-bar">
        <div className="container top-bar-inner">
          <div className="top-bar-right">
            <HeartIcon size={16} outline />
            <span>{slogan}</span>
          </div>
          <LanguageSwitcher locale={locale} />
        </div>
      </div>

      <header className="site-header">
        <div className="container header-inner">
          <Link href={`/${locale}`} className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-myandar.jpg" alt={siteName} className="brand-logo" />
            <span className="brand-text">
              <span className="brand-name">{siteName}</span>
              <span className="brand-tagline">{tagline}</span>
            </span>
          </Link>

          <nav className="desktop-nav" aria-label="Main">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={isActive(l.href) ? "nav-active" : undefined}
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
            <Link href={`/${locale}/campaigns`} className="btn-donate">
              <HeartIcon size={16} />
              {t.donateCta}
            </Link>
            <button
              ref={toggleRef}
              type="button"
              className="mobile-menu-btn"
              aria-label={menuOpen ? t.menuClose : t.menuOpen}
              aria-expanded={menuOpen}
              aria-controls="mobile-drawer"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        {menuOpen ? (
          <>
            <button
              type="button"
              className="mobile-drawer-backdrop"
              aria-label={t.menuClose}
              onClick={closeMenu}
            />
            <nav id="mobile-drawer" className="mobile-drawer" aria-label={t.menuOpen}>
              <button
                type="button"
                className="mobile-drawer-close"
                aria-label={t.menuClose}
                onClick={closeMenu}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </button>
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={isActive(l.href) ? "mobile-drawer-link drawer-link-active" : "mobile-drawer-link"}
                  aria-current={isActive(l.href) ? "page" : undefined}
                  onClick={closeMenu}
                >
                  {l.label}
                </Link>
              ))}
              <div className="mobile-drawer-langs">
                <LanguageSwitcher locale={locale} />
              </div>
            </nav>
          </>
        ) : null}
      </header>
    </>
  );
}
