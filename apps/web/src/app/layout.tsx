import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALE_DIRECTION, SERVICE_NAME } from "@miandar/shared";
import "./globals.css";

/**
 * Root layout (Phase 1 skeleton).
 * Full locale routing (/fa /ar /en) and the design system land in Phase 6;
 * here we only prove the RTL shell + shared-package wiring works.
 */
export const metadata: Metadata = {
  title: "Miandar Khedmat — میان‌دار خدمت",
  description: "Charity management and public donation platform (in development).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang={DEFAULT_LOCALE}
      dir={LOCALE_DIRECTION[DEFAULT_LOCALE]}
      data-service={SERVICE_NAME}
    >
      <body>{children}</body>
    </html>
  );
}
