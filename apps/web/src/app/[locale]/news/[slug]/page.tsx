import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { fmtDate } from "../../../../lib/format";
import { fetchPublic, type PublicNewsDetail } from "../../../../lib/server-api";
import MediaImage from "../../../../components/site/MediaImage";

export const dynamic = "force-dynamic";

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;

  const { status, data: n } = await fetchPublic<PublicNewsDetail>(
    `/api/v1/public/news/${encodeURIComponent(slug)}?locale=${locale}`,
  );
  if (status === 404 || !n) notFound();

  return (
    <article className="page-wrap article-wrap">
      {n.featuredMediaId ? (
        <MediaImage mediaId={n.featuredMediaId} variant="hero" alt={n.title} className="detail-hero-img" />
      ) : null}
      <h1>{n.title}</h1>
      <p className="small meta-line">{fmtDate(locale, n.publishedAt)}</p>
      {n.summary ? <p className="lede">{n.summary}</p> : null}
      {n.bodyHtml ? (
        <div className="rich-body" dangerouslySetInnerHTML={{ __html: n.bodyHtml }} />
      ) : null}
    </article>
  );
}
