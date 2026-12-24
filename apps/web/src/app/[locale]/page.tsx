import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { currencyLabel, fmtDate, fmtMinor, fmtNum } from "../../lib/format";
import {
  fetchPublic,
  settingText,
  type PublicCategory,
  type PublicNewsSummary,
  type PublicReportSummary,
  type PublicSettings,
  type PublicSliderItem,
  type PublicStats,
} from "../../lib/server-api";
import HeroSlider from "../../components/site/HeroSlider";
import CampaignCard from "../../components/site/CampaignCard";
import MediaImage from "../../components/site/MediaImage";

export const dynamic = "force-dynamic";

export default async function PublicHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);

  const [settingsRes, sliderRes, catsRes, newsRes, reportsRes, statsRes] = await Promise.all([
    fetchPublic<{ values: PublicSettings }>("/api/v1/public/settings"),
    fetchPublic<{ items: PublicSliderItem[] }>(`/api/v1/public/slider?locale=${locale}`),
    fetchPublic<{ items: PublicCategory[] }>(`/api/v1/public/categories?locale=${locale}`),
    fetchPublic<{ items: PublicNewsSummary[] }>(`/api/v1/public/news?locale=${locale}&limit=6`),
    fetchPublic<{ items: PublicReportSummary[] }>(`/api/v1/public/reports?locale=${locale}`),
    fetchPublic<PublicStats>("/api/v1/public/stats"),
  ]);

  const settings = settingsRes.data?.values ?? null;
  const slider = sliderRes.data?.items ?? [];
  const categories = catsRes.data?.items ?? [];
  const news = newsRes.data?.items ?? [];
  const reports = (reportsRes.data?.items ?? []).slice(0, 3);
  const stats = statsRes.data;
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
          <h1 className="hero-static-title">{siteName}</h1>
          <p className="hero-static-tagline">{heroSlogan}</p>
          <span className="hero-rule" aria-hidden="true" />
          <p className="hero-static-sub">{tagline}</p>
          <Link className="btn-outline-light" href={`/${locale}/news`}>
            {t.viewAllNews} ←
          </Link>
        </section>
      )}

      {ticker ? (
        <div className="news-ticker">
          <span className="ticker-pill">{t.latestNews}</span>
          <Link href={`/${locale}/news/${ticker.slug}`} className="ticker-headline">
            {ticker.title}
          </Link>
          <Link href={`/${locale}/news/${ticker.slug}`} className="ticker-link">
            {t.readMore} ←
          </Link>
        </div>
      ) : null}

      {stats ? (
        <section className="stats-strip" aria-label={t.statCollected}>
          <div className="stat-item">
            <span className="stat-num">{fmtNum(locale, stats.campaignsCount)}</span>
            <span className="stat-lbl">{t.statCampaigns}</span>
          </div>
          <div className="stat-item">
            <span className="stat-num">
              {fmtMinor(locale, stats.collectedMinor)} {currencyLabel(locale)}
            </span>
            <span className="stat-lbl">{t.statCollected}</span>
          </div>
          <div className="stat-item">
            <span className="stat-num">{fmtNum(locale, stats.reportsCount)}</span>
            <span className="stat-lbl">{t.statReports}</span>
          </div>
        </section>
      ) : null}

      {categories
        .filter((c) => c.previewCampaigns.length > 0)
        .map((cat) => (
          <section key={cat.id} className="category-row" aria-label={cat.name}>
            <div className="section-title">
              <span className="rule" aria-hidden="true" />
              <h2>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="section-icon">
                  <path fill="currentColor" d="M12 22c5-2 8-6.5 8-12V4h-6C8.5 4 4 8.5 4 14c0 3 1.5 6 4 8h4zm0-18.6c.8 2.5.8 5.3 0 7.8-.8-2.5-.8-5.3 0-7.8z" transform="scale(.9) translate(1.2 1)" />
                </svg>
                {cat.name}
              </h2>
              <span className="rule" aria-hidden="true" />
            </div>
            <div className="category-row-grid">
              <aside className="category-intro">
                <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" className="intro-icon">
                  <path fill="none" stroke="currentColor" strokeWidth="1.8" d="M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9zm0 0l1.5-5A2.5 2.5 0 0 1 8 4.5h8a2.5 2.5 0 0 1 2.5 1.5L20 11zm8 10v-9" />
                </svg>
                <h3>{cat.name}</h3>
                {cat.description ? <p>{cat.description}</p> : null}
                <Link className="btn-outline-brand" href={`/${locale}/campaigns?category=${encodeURIComponent(cat.slug)}`}>
                  {t.viewAllCampaigns} ←
                </Link>
              </aside>
              <div className="campaign-grid">
                {cat.previewCampaigns.map((c) => (
                  <CampaignCard key={c.id} campaign={c} locale={locale} />
                ))}
              </div>
            </div>
          </section>
        ))}

      {reports.length > 0 ? (
        <section className="reports-row">
          <div className="section-title">
            <span className="rule" aria-hidden="true" />
            <h2>{t.latestReports}</h2>
            <span className="rule" aria-hidden="true" />
          </div>
          <div className="reports-grid">
            {reports.map((r) => (
              <article key={r.id} className="report-card">
                <Link href={`/${locale}/reports/${r.id}`} className="card-media-link">
                  {r.cardMediaId ? (
                    <MediaImage mediaId={r.cardMediaId} variant="card" alt={r.title} className="card-media" />
                  ) : (
                    <div className="card-media card-media-placeholder" aria-hidden="true" />
                  )}
                </Link>
                <div className="card-body">
                  <h3 className="card-title">
                    <Link href={`/${locale}/reports/${r.id}`}>{r.title}</Link>
                  </h3>
                  {r.summary ? <p className="card-summary">{r.summary}</p> : null}
                  <p className="small">{fmtDate(locale, r.publishedAt)}</p>
                  <Link href={`/${locale}/reports/${r.id}`} className="text-link">
                    {t.viewReport} ←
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
