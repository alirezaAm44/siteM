import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import {
  DEFAULT_LOCALE,
  LOCALE_DIRECTION,
  SERVICE_NAME,
  isLocale,
  type Locale,
} from "@miandar/shared";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "@fontsource/vazirmatn/800.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";

/**
 * Root layout (Phase 6): self-hosted fonts; html lang/dir follow the
 * [locale] segment (stamped by middleware as x-mk-locale; child params
 * do not reach the root layout) and default to fa/RTL for /admin.
 */
export const metadata: Metadata = {
  title: "میان‌دار خدمت — Miandar Khedmat",
  description: "Charity management and public donation platform.",
};

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
}) {
  const { locale: rawParam } = await params;
  const headerLocale = (await headers()).get("x-mk-locale");
  const raw = rawParam ?? headerLocale;
  const locale: Locale = raw && isLocale(raw) ? raw : DEFAULT_LOCALE;
  return (
    <html lang={locale} dir={LOCALE_DIRECTION[locale]} data-service={SERVICE_NAME}>
      <body>{children}</body>
    </html>
  );
}
