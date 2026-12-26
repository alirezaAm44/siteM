import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../../../lib/pub-i18n";
import { fmtDate } from "../../../../lib/format";
import { fetchPublic, type PublicReportDetail } from "../../../../lib/server-api";
import MediaImage from "../../../../components/site/MediaImage";

export const dynamic = "force-dynamic";

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: raw, id } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);

  const { status, data: r } = await fetchPublic<PublicReportDetail>(
    `/api/v1/public/reports/${encodeURIComponent(id)}?locale=${locale}`,
  );
  if (status === 404 || !r) notFound();

  return (
    <article className="page-wrap article-wrap">
      {r.cardMediaId ? (
        <MediaImage mediaId={r.cardMediaId} variant="hero" alt={r.title} className="detail-hero-img" />
      ) : null}
      <h1>{r.title}</h1>
      <p className="small meta-line">
        {fmtDate(locale, r.publishedAt)}
        {r.campaignSlug ? (
          <>
            {" · "}
            <Link href={`/${locale}/campaigns/${r.campaignSlug}`}>{r.campaignSlug}</Link>
          </>
        ) : null}
      </p>
      {r.summary ? <p className="lede">{r.summary}</p> : null}
      {r.bodyHtml ? (
        <div className="rich-body" dangerouslySetInnerHTML={{ __html: r.bodyHtml }} />
      ) : null}
      <p>
        <Link href={`/${locale}/reports`} className="back-link">
          ← {t.reportsTitle}
        </Link>
      </p>
    </article>
  );
}
