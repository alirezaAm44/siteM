import Link from "next/link";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { fmtYear } from "../../lib/format";
import { settingText, type PublicSettings } from "../../lib/server-api";

function SocialIcon({ name }: { name: string }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 21,
    height: 21,
    "aria-hidden": true as const,
    fill: "currentColor",
  };
  switch (name) {
    case "telegram":
      return (
        <svg {...common}>
          <path d="M21.9 4.6 19 19.3c-.2 1-.8 1.2-1.7.8l-4.6-3.4-2.2 2.1c-.25.25-.46.46-.94.46l.34-4.9 8.9-8c.39-.35-.08-.54-.6-.2L7.2 13.2l-4.7-1.5c-1-.32-1-1 .23-1.5L20.9 3.2c.85-.3 1.5.2 1.24.66-.08.14-.15.3-.24.74z" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...common}>
          <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.5c0-1.3-.03-3-1.83-3-1.83 0-2.1 1.43-2.1 2.9V21H9z" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common}>
          <path d="M23 12s-.02-3.6-.46-5.2a2.8 2.8 0 0 0-2-2C18.8 4.4 12 4.4 12 4.4s-6.8 0-8.54.4a2.8 2.8 0 0 0-2 2C1.02 8.4 1 12 1 12s.02 3.6.46 5.2a2.8 2.8 0 0 0 2 2c1.74.4 8.54.4 8.54.4s6.8 0 8.54-.4a2.8 2.8 0 0 0 2-2c.44-1.6.46-5.2.46-5.2zM9.8 15.5v-7l6 3.5z" />
        </svg>
      );
    default:
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.6 3 14.4 0 18M12 3c-3 3.6-3 14.4 0 18" />
        </svg>
      );
  }
}

const KNOWN_SOCIALS = ["telegram", "instagram", "linkedin", "youtube", "website"] as const;

function socialLinks(settings: PublicSettings | null): Array<{ name: string; href: string }> {
  const raw = settings?.socialLinks;
  if (!raw || typeof raw !== "object") return [];
  const out: Array<{ name: string; href: string }> = [];
  for (const name of KNOWN_SOCIALS) {
    const value = (raw as Record<string, unknown>)[name];
    if (typeof value === "string" && /^https?:\/\//i.test(value)) {
      out.push({ name, href: value });
    }
  }
  // Any additional custom keys are kept (icon falls back to globe).
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    if ((KNOWN_SOCIALS as readonly string[]).includes(name)) continue;
    if (typeof value === "string" && /^https?:\/\//i.test(value)) out.push({ name, href: value });
  }
  return out;
}

/**
 * Footer per the approved reference: two-tone wave (red swoosh over deep
 * green), quick links at the start, slogan with heart in the center,
 * social icons at the end, separator line, privacy + copyright row.
 */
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
      <svg className="footer-wave" viewBox="0 0 1440 72" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0,30 C240,62 480,8 720,28 C960,48 1200,14 1440,36"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3.5"
        />
        <path
          d="M0,44 C240,70 480,20 720,38 C960,56 1200,26 1440,48 L1440,72 L0,72 Z"
          fill="var(--brand-dark)"
        />
      </svg>
      <div className="footer-inner">
        <div className="footer-row-main">
          <nav className="footer-links" aria-label={t.footerQuickLinks}>
            <Link href={`/${locale}/pages/about-us`}>{t.navAbout}</Link>
            <span aria-hidden="true">|</span>
            <Link href={`/${locale}/campaigns`}>{t.navCampaigns}</Link>
            <span aria-hidden="true">|</span>
            <Link href={`/${locale}/news`}>{t.navNews}</Link>
            <span aria-hidden="true">|</span>
            <Link href={`/${locale}/contact`}>{t.navContact}</Link>
          </nav>
          <p className="footer-slogan">
            {t.footerSlogan}
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="footer-heart">
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                d="M12 20.5S4 15.5 4 9.8C4 6.9 6.2 5 8.6 5c1.5 0 2.7.8 3.4 1.9C12.7 5.8 13.9 5 15.4 5 17.8 5 20 6.9 20 9.8c0 5.7-8 10.7-8 10.7z"
              />
            </svg>
          </p>
          <div className="footer-socials">
            {socials.map((s) => (
              <a key={s.name} href={s.href} target="_blank" rel="noreferrer" aria-label={s.name} className="social-btn">
                <SocialIcon name={s.name} />
              </a>
            ))}
          </div>
        </div>
        <div className="footer-bottom">
          <span className="footer-privacy">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6l7-3z" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t.footerPrivacy}
          </span>
          <span className="footer-copy">
            © {fmtYear(locale)} - {siteName}. {t.footerRights}
          </span>
        </div>
      </div>
    </footer>
  );
}
