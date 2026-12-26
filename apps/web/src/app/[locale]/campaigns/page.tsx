import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../../lib/pub-i18n";
import {
  fetchPublic,
  type PublicCampaignSummary,
  type PublicCategory,
} from "../../../lib/server-api";
import CampaignCard from "../../../components/site/CampaignCard";

export const dynamic = "force-dynamic";

export default async function CampaignsListPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; q?: string; page?: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const limit = 12;

  const qs = new URLSearchParams({ locale, page: String(page), limit: String(limit) });
  if (sp.category) qs.set("category", sp.category);
  if (sp.q) qs.set("q", sp.q);

  const [catsRes, listRes] = await Promise.all([
    fetchPublic<{ items: PublicCategory[] }>(`/api/v1/public/categories?locale=${locale}`),
    fetchPublic<{ items: PublicCampaignSummary[]; total: number; page: number; limit: number }>(
      `/api/v1/public/campaigns?${qs.toString()}`,
    ),
  ]);

  const categories = catsRes.data?.items ?? [];
  const items = listRes.data?.items ?? [];
  const total = listRes.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const pageHref = (p: number) => {
    const u = new URLSearchParams();
    if (sp.category) u.set("category", sp.category);
    if (sp.q) u.set("q", sp.q);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return `/${locale}/campaigns${s ? `?${s}` : ""}`;
  };

  return (
    <div className="page-wrap">
      <div className="page-head">
        <h1>{t.campaignsTitle}</h1>
      </div>
      <form className="filter-bar" method="get" action={`/${locale}/campaigns`}>
        <input type="hidden" name="locale" value={locale} />
        <div className="field">
          <label htmlFor="f-q">{t.searchButton}</label>
          <input id="f-q" name="q" type="search" placeholder={t.searchPlaceholder} defaultValue={sp.q ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="f-cat">{t.allCategories}</label>
          <select id="f-cat" name="category" defaultValue={sp.category ?? ""}>
            <option value="">{t.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn" type="submit">
          {t.searchButton}
        </button>
      </form>

      {items.length === 0 ? (
        <p className="empty-note">{t.noCampaigns}</p>
      ) : (
        <div className="campaign-grid campaign-grid-page">
          {items.map((c) => (
            <CampaignCard key={c.id} campaign={c} locale={locale} />
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <nav className="pagination" aria-label="Pagination">
          {page > 1 ? <Link href={pageHref(page - 1)}>‹</Link> : null}
          <span>
            {page} / {totalPages}
          </span>
          {page < totalPages ? <Link href={pageHref(page + 1)}>›</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
