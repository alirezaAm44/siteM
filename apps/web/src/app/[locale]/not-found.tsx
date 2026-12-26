import Link from "next/link";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";

export default async function PublicNotFound({
  params,
}: {
  params?: Promise<{ locale?: string }>;
}) {
  const raw = params ? (await params).locale : undefined;
  const locale: Locale = raw && isLocale(raw) ? raw : "fa";
  const t = pubMessages(locale);
  return (
    <div className="page-wrap notfound-wrap">
      <h1>{t.notFoundTitle}</h1>
      <p>{t.notFoundBody}</p>
      <Link href={`/${locale}`} className="btn">
        {t.backHome}
      </Link>
    </div>
  );
}
