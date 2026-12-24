import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import Header from "../../components/site/Header";
import Footer from "../../components/site/Footer";
import { fetchPublic, type PublicSettings } from "../../lib/server-api";

/** Public site shell per locale (header/footer + public settings). */
export default async function PublicLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;

  const { data } = await fetchPublic<{ values: PublicSettings }>("/api/v1/public/settings");
  const settings = data?.values ?? null;

  return (
    <div className={`public-site site-${locale}`}>
      <a className="skip-link" href="#public-main">
        {locale === "en" ? "Skip to content" : locale === "ar" ? "تخطَّ إلى المحتوى" : "پرش به محتوای اصلی"}
      </a>
      <Header locale={locale} settings={settings} />
      <main id="public-main">{children}</main>
      <Footer locale={locale} settings={settings} />
    </div>
  );
}
