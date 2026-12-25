import Link from "next/link";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { currencyLabel, fmtDate, fmtMinor, fmtNum } from "../../lib/format";
import type { PublicCampaignSummary } from "../../lib/server-api";
import MediaImage from "./MediaImage";

/**
 * Campaign card per the approved reference: 4:3 photo, status badge at
 * the inline-start top corner, bold title, location, green progress
 * bar, «{pct}% تا پایان {date}» meta line with clock, full-width red
 * details button. Heights stay equal within a rail (flex column with
 * the button pinned by margin-top:auto).
 */
export default function CampaignCard({
  campaign,
  locale,
}: {
  campaign: PublicCampaignSummary;
  locale: Locale;
}) {
  const t = pubMessages(locale);
  const pct = Math.max(0, Math.min(100, campaign.progressPercent));
  const progressText = campaign.endsAt
    ? t.progressEndLine
        .replace("{pct}", fmtNum(locale, pct))
        .replace("{date}", fmtDate(locale, campaign.endsAt))
    : t.percentCollected.replace("{pct}", fmtNum(locale, pct));

  return (
    <article className="campaign-card">
      <Link href={`/${locale}/campaigns/${campaign.slug}`} className="card-media-link">
        {campaign.featuredMediaId ? (
          <MediaImage mediaId={campaign.featuredMediaId} variant="card" alt={campaign.title} className="card-media" />
        ) : (
          <div className="card-media card-media-placeholder" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="44" height="44">
              <path fill="currentColor" d="M12 21s-7.5-4.6-10-9C.4 8.9 2.3 5 5.8 5c2 0 3.4 1.1 4.2 2.3h4C15 6.1 16.4 5 18.4 5c3.5 0 5.4 3.9 3.8 7-2.5 4.4-10 9-10 9z" transform="scale(.85) translate(2 1.5)" />
            </svg>
          </div>
        )}
        {campaign.status === "active" ? <span className="card-badge">{t.activeBadge}</span> : null}
      </Link>
      <div className="card-body">
        <h3 className="card-title">
          <Link href={`/${locale}/campaigns/${campaign.slug}`}>{campaign.title}</Link>
        </h3>
        {campaign.locationText ? (
          <p className="card-location">
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
            </svg>
            {campaign.locationText}
          </p>
        ) : null}
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={`${t.collected} ${fmtMinor(locale, campaign.collectedMinor)} ${currencyLabel(locale)} ${t.target} ${fmtMinor(locale, campaign.targetMinor)}`}
        >
          <span className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="card-progress-text">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" className="clock-icon">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          {progressText}
        </p>
        <Link href={`/${locale}/campaigns/${campaign.slug}`} className="btn-card">
          {t.viewDetails}
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="btn-chevron">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>
    </article>
  );
}
