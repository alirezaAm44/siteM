import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../../lib/pub-i18n";
import { fmtDate } from "../../../lib/format";
import { fetchPublic, type PublicNewsSummary } from "../../../lib/server-api";
import MediaImage from "../../../components/site/MediaImage";

export const dynamic = "force-dynamic";

export default async function NewsListPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const limit = 12;

  const { data } = await fetchPublic<{ items: PublicNewsSummary[]; page: number; limit: number }>(
    `/api/v1/public/news?locale=${locale}&page=${page}&limit=${limit}`,
  );
  const items = data?.items ?? [];

  return (
    <div className="page-wrap">
      <div className="page-head">
        <h1>{t.newsTitle}</h1>
      </div>
      {items.length === 0 ? (
        <p className="empty-note">{t.noNews}</p>
      ) : (
        <div className="news-grid">
          {items.map((n) => (
            <article key={n.id} className="report-card">
              <Link href={`/${locale}/news/${n.slug}`} className="card-media-link">
                {n.featuredMediaId ? (
                  <MediaImage mediaId={n.featuredMediaId} variant="card" alt={n.title} className="card-media" />
                ) : (
                  <div className="card-media card-media-placeholder" aria-hidden="true" />
                )}
              </Link>
              <div className="card-body">
                <h3 className="card-title">
                  <Link href={`/${locale}/news/${n.slug}`}>{n.title}</Link>
                </h3>
                {n.summary ? <p className="card-summary">{n.summary}</p> : null}
                <p className="small">{fmtDate(locale, n.publishedAt)}</p>
                <Link href={`/${locale}/news/${n.slug}`} className="text-link">
                  {t.readMore} ←
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
      <nav className="pagination" aria-label="Pagination">
        {page > 1 ? <Link href={`/${locale}/news?page=${page - 1}`}>‹</Link> : null}
        <span>{page}</span>
        {items.length === limit ? <Link href={`/${locale}/news?page=${page + 1}`}>›</Link> : null}
      </nav>
    </div>
  );
}
