import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../../lib/pub-i18n";
import { fmtDate } from "../../../lib/format";
import { fetchPublic, type PublicReportSummary } from "../../../lib/server-api";
import MediaImage from "../../../components/site/MediaImage";

export const dynamic = "force-dynamic";

export default async function ReportsListPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);

  const { data } = await fetchPublic<{ items: PublicReportSummary[] }>(
    `/api/v1/public/reports?locale=${locale}`,
  );
  const items = data?.items ?? [];

  return (
    <div className="page-wrap">
      <div className="page-head">
        <h1>{t.reportsTitle}</h1>
      </div>
      {items.length === 0 ? (
        <p className="empty-note">{t.noReports}</p>
      ) : (
        <div className="reports-grid">
          {items.map((r) => (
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
      )}
    </div>
  );
}
