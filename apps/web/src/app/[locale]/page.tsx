import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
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

/** Leaf mark beside the campaigns heading (supplied design). */
function LeafIcon() {
  return (
    <svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true" className="section-title-icon">
      <path d="M12 21v-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path fill="currentColor" d="M12 13C12 8.5 9 5.5 4.5 5c.3 4.8 3 8 7.5 8zM12 11c0-4.5 3-7.5 7.5-8-.3 4.8-3 8-7.5 8z" />
    </svg>
  );
}

/** Document mark beside the reports heading. */
function DocIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" className="section-title-icon">
      <path fill="currentColor" d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" opacity=".92" />
      <path d="M8 10h8M8 13.5h8M8 17h5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path fill="#fff" d="M14 3v4h4l-4-4z" opacity=".85" />
    </svg>
  );
}

/** Gift-with-heart mark for the featured (category intro) card. */
function GiftHeartIcon() {
  return (
    <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true" className="featured-icon">
      <path fill="#dc1f36" d="M32 17c-2.6-4.2-9.4-5.2-11.6-.2-2 4.6 2.6 9 11.6 13.7C41 25.8 45.6 21.4 43.6 16.8 41.4 11.8 34.6 12.8 32 17z" />
      <path fill="none" stroke="#0a5c36" strokeWidth="3" strokeLinecap="round" d="M24 24c-4-3-8-2.6-9 1-.9 3.2 2.4 5.4 8 6M40 24c4-3 8-2.6 9 1 .9 3.2-2.4 5.4-8 6" />
      <rect x="15" y="29" width="34" height="26" rx="4" fill="#0a5c36" />
      <rect x="29" y="29" width="6" height="26" fill="#07452a" />
      <rect x="13" y="24" width="38" height="7" rx="3.5" fill="#22a853" />
    </svg>
  );
}

/** Megaphone mark inside the ticker badge. */
function MegaphoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path fill="currentColor" d="M3 10v4a1 1 0 0 0 1 1h2l3.5 5.5c.3.5 1 .4 1.1-.2l1-5.3H18a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2h-6.4L10.6 2.7c-.1-.6-.8-.7-1.1-.2L6 8H4a1 1 0 0 0-1 1v1zm14.5 4.5a4.5 4.5 0 0 0 0-5" transform="scale(.92) translate(1 1)" />
    </svg>
  );
}

/** Forward arrow (points right in LTR; flipped by CSS in RTL). */
function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="arrow-icon">
      <path d="M4 12h15M13 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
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
        <HeroSlider
          items={slider}
          locale={locale}
          subtitle={tagline}
          viewAllLabel={t.viewAllNews}
          prevLabel={t.heroPrev}
          nextLabel={t.heroNext}
        />
      ) : (
        <section className="hero">
          <div className="hero-img hero-placeholder" aria-hidden="true" />
          <div className="hero-shade" aria-hidden="true" />
          <div className="hero-content">
            <h2>{siteName}</h2>
            <h3>{tagline}</h3>
            <p>{heroSlogan}</p>
            <Link className="btn-hero-outline" href={`/${locale}/news`}>
              {t.viewAllNews}
              <ArrowIcon />
            </Link>
          </div>
        </section>
      )}

      {ticker ? (
        <div className="news-ticker">
          <div className="container news-ticker-inner">
            <span className="ticker-badge">
              <MegaphoneIcon />
              {t.latestNews}
            </span>
            <Link href={`/${locale}/news/${ticker.slug}`} className="ticker-text">
              {ticker.title}
            </Link>
            <Link href={`/${locale}/news/${ticker.slug}`} className="ticker-link">
              {t.readMore}
              <ArrowIcon />
            </Link>
          </div>
        </div>
      ) : null}

      <section className="campaigns-wrapper">
        <div className="section-title container">
          <LeafIcon />
          <h2>{t.activeCampaigns}</h2>
        </div>

        {categories.length === 0 ? (
          <p className="empty-note container">{t.noCampaigns}</p>
        ) : (
          categories.map((cat) => (
            <div className="container campaign-block" key={cat.id}>
              <CampaignRail label={cat.name}>
                <article className="campaign-card featured">
                  <GiftHeartIcon />
                  <h3>{cat.name}</h3>
                  {cat.description ? <p>{cat.description}</p> : null}
                  <Link
                    className="btn-outline-dark"
                    href={`/${locale}/campaigns?category=${encodeURIComponent(cat.slug)}`}
                  >
                    {t.viewAllCampaigns}
                    <span className="dir-arrow">←</span>
                  </Link>
                </article>
                {cat.previewCampaigns.map((c) => (
                  <CampaignCard key={c.id} campaign={c} locale={locale} />
                ))}
              </CampaignRail>
            </div>
          ))
        )}
      </section>

      {reports.length > 0 ? (
        <section className="container reports-section">
          <div className="section-title">
            <DocIcon />
            <h2>{t.latestReports}</h2>
          </div>
          <div className="reports-grid">
            {reports.map((r) => (
              <article key={r.id} className="report-card">
                <Link href={`/${locale}/reports/${r.id}`} className="report-media-link">
                  {r.cardMediaId ? (
                    <MediaImage mediaId={r.cardMediaId} variant="card" alt={r.title} className="report-img" />
                  ) : (
                    <div className="report-img card-media-placeholder" aria-hidden="true" />
                  )}
                </Link>
                <div className="report-body">
                  <h3>
                    <Link href={`/${locale}/reports/${r.id}`}>{r.title}</Link>
                  </h3>
                  {r.summary ? <p className="report-summary">{r.summary}</p> : null}
                  <Link href={`/${locale}/reports/${r.id}`} className="report-link">
                    {t.viewReport}
                    <ArrowIcon />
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
