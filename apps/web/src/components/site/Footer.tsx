import Link from "next/link";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { fmtYear } from "../../lib/format";
import { settingText, type PublicSettings } from "../../lib/server-api";

function socialLinks(settings: PublicSettings | null): Array<{ name: string; href: string }> {
  const raw = settings?.socialLinks;
  if (!raw || typeof raw !== "object") return [];
  const out: Array<{ name: string; href: string }> = [];
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string" && /^https?:\/\//i.test(value)) {
      out.push({ name, href: value });
    }
  }
  return out;
}

/** Public footer with wave divider (per mock), quick links, socials. */
export default function Footer({
  locale,
  settings,
}: {
  locale: Locale;
  settings: PublicSettings | null;
}) {
  const t = pubMessages(locale);
  const siteName = settingText(settings, "siteName") ?? t.siteNameDefault;
  const socials = socialLinks(settings);

  return (
    <footer className="site-footer">
      <svg className="footer-wave" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,30 C240,70 480,0 720,25 C960,50 1200,10 1440,35 L1440,60 L0,60 Z" fill="var(--brand-dark)" />
      </svg>
      <div className="footer-inner">
        <div className="footer-socials">
          {socials.map((s) => (
            <a key={s.name} href={s.href} target="_blank" rel="noreferrer" aria-label={s.name} className="social-btn">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </a>
          ))}
        </div>
        <p className="footer-slogan">{t.footerSlogan}</p>
        <nav className="footer-links" aria-label={t.footerQuickLinks}>
          <Link href={`/${locale}/pages/about-us`}>{t.navAbout}</Link>
          <span aria-hidden="true">|</span>
          <Link href={`/${locale}/campaigns`}>{t.navCampaigns}</Link>
          <span aria-hidden="true">|</span>
          <Link href={`/${locale}/news`}>{t.navNews}</Link>
          <span aria-hidden="true">|</span>
          <Link href={`/${locale}/contact`}>{t.navContact}</Link>
        </nav>
        <div className="footer-bottom">
          <span className="footer-privacy">
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6l7-3z" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            {t.footerPrivacy}
          </span>
          <span>
            © {fmtYear(locale)} {siteName}. {t.footerRights}
          </span>
        </div>
      </div>
    </footer>
  );
}
