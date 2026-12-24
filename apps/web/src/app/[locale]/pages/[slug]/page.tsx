import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { fetchPublic, type PublicPageContent } from "../../../../lib/server-api";

export const dynamic = "force-dynamic";

/** CMS static pages (about-us, contact info, faq…) by slug. */
export default async function CmsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;

  const { status, data: p } = await fetchPublic<PublicPageContent>(
    `/api/v1/public/pages/${encodeURIComponent(slug)}?locale=${locale}`,
  );
  if (status === 404 || !p) notFound();

  return (
    <article className="page-wrap article-wrap">
      <h1>{p.title}</h1>
      {p.bodyHtml ? (
        <div className="rich-body" dangerouslySetInnerHTML={{ __html: p.bodyHtml }} />
      ) : null}
    </article>
  );
}
