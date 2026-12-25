import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { fmtDate } from "../../lib/format";
import {
  fetchPublic,
  settingText,
  type PublicCategory,
  type PublicNewsSummary,
  type PublicReportSummary,
  type PublicSettings,
  type PublicSliderItem,
} from "../../lib/server-api";
import HeroSlider from "../../components/site/HeroSlider";
import CampaignCard from "../../components/site/CampaignCard";
import CampaignRail from "../../components/site/CampaignRail";
import MediaImage from "../../components/site/MediaImage";

export const dynamic = "force-dynamic";

/** Sprouting-leaf mark used beside the «پویش‌های فعال» heading (reference). */
function LeafIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" className="heading-leaf">
      <path fill="currentColor" d="M12 21v-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path fill="currentColor" d="M12 13C12 8.5 9 5.5 4.5 5c.3 4.8 3 8 7.5 8zM12 11c0-4.5 3-7.5 7.5-8-.3 4.8-3 8-7.5 8z" />
    </svg>
  );
}

/** Gift-with-heart mark for category introduction panels (reference). */
function GiftHeartIcon() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" className="intro-icon">
      <path fill="#e11d2e" d="M32 17c-2.6-4.2-9.4-5.2-11.6-.2-2 4.6 2.6 9 11.6 13.7C41 25.8 45.6 21.4 43.6 16.8 41.4 11.8 34.6 12.8 32 17z" />
      <path fill="none" stroke="#0e7a3e" strokeWidth="3" strokeLinecap="round" d="M24 24c-4-3-8-2.6-9 1-.9 3.2 2.4 5.4 8 6M40 24c4-3 8-2.6 9 1 .9 3.2-2.4 5.4-8 6" />
      <rect x="15" y="29" width="34" height="26" rx="4" fill="#0e7a3e" />
      <rect x="29" y="29" width="6" height="26" fill="#0a5c30" />
      <rect x="13" y="24" width="38" height="7" rx="3.5" fill="#12a150" />
    </svg>
  );
}

/** Document mark beside the reports heading (reference). */
function DocIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" className="heading-doc">
      <path fill="currentColor" d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" opacity=".92" />
      <path fill="#fff" d="M8 10h8M8 13.5h8M8 17h5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <path fill="#fff" d="M14 3v4h4l-4-4z" opacity=".85" />
    </svg>
  );
}

export default async function PublicHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);

  const [settingsRes, sliderRes, catsRes, newsRes, reportsRes] = await Promise.all([
    fetchPublic<{ values: PublicSettings }>("/api/v1/public/settings"),
    fetchPublic<{ items: PublicSliderItem[] }>(`/api/v1/public/slider?locale=${locale}`),
    fetchPublic<{ items: PublicCategory[] }>(`/api/v1/public/categories?locale=${locale}`),
    fetchPublic<{ items: PublicNewsSummary[] }>(`/api/v1/public/news?locale=${locale}&limit=6`),
    fetchPublic<{ items: PublicReportSummary[] }>(`/api/v1/public/reports?locale=${locale}`),
  ]);

  const settings = settingsRes.data?.values ?? null;
  const slider = sliderRes.data?.items ?? [];
  const categories = (catsRes.data?.items ?? []).filter((c) => c.previewCampaigns.length > 0);
  const news = newsRes.data?.items ?? [];
  const reports = (reportsRes.data?.items ?? []).slice(0, 3);
  const siteName = settingText(settings, "siteName") ?? t.siteNameDefault;
  const tagline = settingText(settings, "tagline") ?? t.taglineDefault;
  const heroSlogan = settingText(settings, "heroSlogan") ?? t.heroSloganDefault;
  const ticker = news[0];

  return (
    <div className="home">
      {slider.length > 0 ? (
        <HeroSlider items={slider} locale={locale} viewAllLabel={t.viewAllNews} />
      ) : (
        <section className="hero-static">
          <div className="hero-static-inner">
            <h1 className="hero-static-title">{siteName}</h1>
            <p className="hero-static-tagline">{heroSlogan}</p>
            <span className="hero-rule" aria-hidden="true" />
            <p className="hero-static-sub">{tagline}</p>
            <Link className="btn-outline-light" href={`/${locale}/news`}>
              {t.viewAllNews}
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="btn-chevron">
                <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </div>
        </section>
      )}

      {ticker ? (
        <div className="ticker-wrap">
          <div className="news-ticker">
            <span className="ticker-pill">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path fill="currentColor" d="M3 10v4a1 1 0 0 0 1 1h2l3.5 5.5c.3.5 1 .4 1.1-.2l1-5.3H18a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2h-6.4L10.6 2.7c-.1-.6-.8-.7-1.1-.2L6 8H4a1 1 0 0 0-1 1v1zm14.5 4.5a4.5 4.5 0 0 0 0-5" transform="scale(.92) translate(1 1)" />
              </svg>
              {t.latestNews}
            </span>
            <Link href={`/${locale}/news/${ticker.slug}`} className="ticker-headline">
              {ticker.title}
            </Link>
            <Link href={`/${locale}/news/${ticker.slug}`} className="ticker-link">
              {t.readMore} <span className="dir-arrow">←</span>
            </Link>
          </div>
        </div>
      ) : null}

      <section className="campaigns-section">
        <div className="brand-heading">
          <span className="brand-heading-line brand-heading-line-start" aria-hidden="true" />
          <h2>
            {t.activeCampaigns}
            <LeafIcon />
          </h2>
          <span className="brand-heading-line brand-heading-line-end" aria-hidden="true" />
        </div>

        {categories.length === 0 ? (
          <p className="empty-note">{t.noCampaigns}</p>
        ) : (
          categories.map((cat) => (
            <section key={cat.id} className="category-row" aria-label={cat.name}>
              <div className="category-row-grid">
                <aside className="category-intro">
                  <GiftHeartIcon />
                  <h3>{cat.name}</h3>
                  {cat.description ? <p>{cat.description}</p> : null}
                  <Link className="btn-outline-brand" href={`/${locale}/campaigns?category=${encodeURIComponent(cat.slug)}`}>
                    {t.viewAllCampaigns} <span className="dir-arrow">←</span>
                  </Link>
                </aside>
                <CampaignRail label={cat.name}>
                  {cat.previewCampaigns.map((c) => (
                    <CampaignCard key={c.id} campaign={c} locale={locale} />
                  ))}
                </CampaignRail>
              </div>
            </section>
          ))
        )}
      </section>

      {reports.length > 0 ? (
        <section className="reports-row">
          <div className="brand-heading">
            <span className="brand-heading-line brand-heading-line-start" aria-hidden="true" />
            <h2>
              <DocIcon />
              {t.latestReports}
            </h2>
            <span className="brand-heading-line brand-heading-line-end" aria-hidden="true" />
          </div>
          <div className="reports-grid">
            {reports.map((r) => (
              <article key={r.id} className="report-card">
                <Link href={`/${locale}/reports/${r.id}`} className="card-media-link">
                  {r.cardMediaId ? (
                    <MediaImage mediaId={r.cardMediaId} variant="card" alt={r.title} className="card-media report-media" />
                  ) : (
                    <div className="card-media card-media-placeholder report-media" aria-hidden="true" />
                  )}
                </Link>
                <div className="card-body">
                  <h3 className="card-title">
                    <Link href={`/${locale}/reports/${r.id}`}>{r.title}</Link>
                  </h3>
                  {r.summary ? <p className="card-summary">{r.summary}</p> : null}
                  <p className="card-date">{fmtDate(locale, r.publishedAt)}</p>
                  <Link href={`/${locale}/reports/${r.id}`} className="text-link">
                    {t.viewReport} <span className="dir-arrow">←</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
