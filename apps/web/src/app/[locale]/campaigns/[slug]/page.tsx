import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../../../lib/pub-i18n";
import { currencyLabel, fmtDate, fmtMinor, fmtNum, remainingMinor } from "../../../../lib/format";
import { fetchPublic, type PublicCampaignDetail } from "../../../../lib/server-api";
import CampaignCard from "../../../../components/site/CampaignCard";
import MediaImage from "../../../../components/site/MediaImage";
import DonateWidget from "../../../../components/site/DonateWidget";

export const dynamic = "force-dynamic";

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);

  const { status, data: c } = await fetchPublic<PublicCampaignDetail>(
    `/api/v1/public/campaigns/${encodeURIComponent(slug)}?locale=${locale}`,
  );
  if (status === 404 || !c) notFound();

  const pct = Math.max(0, Math.min(100, c.progressPercent));
  const gallery = c.gallery.filter((g) => g.kind === "gallery");

  return (
    <div className="page-wrap">
      <Link href={`/${locale}/campaigns`} className="back-link">
        ← {t.backToCampaigns}
      </Link>
      <div className="detail-grid">
        <article className="detail-main">
          {c.featuredMediaId ? (
            <MediaImage mediaId={c.featuredMediaId} variant="hero" alt={c.title} className="detail-hero-img" />
          ) : null}
          <h1>{c.title}</h1>
          {c.summary ? <p className="lede">{c.summary}</p> : null}
          {c.descriptionHtml ? (
            <div className="rich-body" dangerouslySetInnerHTML={{ __html: c.descriptionHtml }} />
          ) : null}

          {gallery.length > 0 ? (
            <section>
              <h2>{t.gallery}</h2>
              <div className="gallery-grid">
                {gallery.map((g) => (
                  <MediaImage key={g.id} mediaId={g.mediaId} variant="card" alt={c.title} className="gallery-img" />
                ))}
              </div>
            </section>
          ) : null}

          {c.seriesStages.length > 0 ? (
            <section>
              <h2>{t.seriesStages}</h2>
              <ol className="stage-list">
                {c.seriesStages.map((s) => (
                  <li key={s.id} className={s.isCurrent ? "stage stage-current" : "stage"}>
                    <Link href={`/${locale}/campaigns/${s.slug}`}>{s.title}</Link>
                    <span className="small">
                      {s.isCurrent ? ` — ${t.currentStage}` : ""} · {fmtDate(locale, s.startsAt)}
                      {s.publishedReportsCount > 0
                        ? ` · ${s.publishedReportsCount} ${t.publishedReports}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </article>

        <aside className="detail-side">
          <div className="progress-box">
            <div className="progress progress-lg" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t.collected}>
              <span className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="progress-big">{t.percentCollected.replace("{pct}", fmtNum(locale, pct))}</p>
            <dl className="amounts">
              <div>
                <dt>{t.collected}</dt>
                <dd>
                  {fmtMinor(locale, c.collectedMinor)} {currencyLabel(locale)}
                </dd>
              </div>
              <div>
                <dt>{t.target}</dt>
                <dd>
                  {fmtMinor(locale, c.targetMinor)} {currencyLabel(locale)}
                </dd>
              </div>
              <div>
                <dt>{t.remaining}</dt>
                <dd>
                  {fmtMinor(locale, remainingMinor(c.collectedMinor, c.targetMinor))} {currencyLabel(locale)}
                </dd>
              </div>
              {c.endsAt ? (
                <div>
                  <dt>{t.endsAt}</dt>
                  <dd>{fmtDate(locale, c.endsAt)}</dd>
                </div>
              ) : null}
              {c.locationText ? (
                <div>
                  <dt>{c.locationText}</dt>
                  <dd />
                </div>
              ) : null}
            </dl>
          </div>
          <DonateWidget locale={locale} campaignSlug={c.slug} />
        </aside>
      </div>

      {c.relatedCampaigns.length > 0 ? (
        <section>
          <div className="section-title">
            <span className="rule" aria-hidden="true" />
            <h2>{t.relatedCampaigns}</h2>
            <span className="rule" aria-hidden="true" />
          </div>
          <div className="campaign-grid campaign-grid-page">
            {c.relatedCampaigns.map((r) => (
              <CampaignCard key={r.id} campaign={r} locale={locale} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
