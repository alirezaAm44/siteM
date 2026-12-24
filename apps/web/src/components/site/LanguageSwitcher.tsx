"use client";

/** Locale switcher: rewrites the /{locale} prefix of the current path. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOCALES, type Locale } from "@miandar/shared";

const LABELS: Record<Locale, string> = { fa: "فارسی", ar: "العربية", en: "English" };

export default function LanguageSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname() ?? `/${locale}`;
  const rest = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "");
  return (
    <span className="lang-switch" aria-label="Language">
      {LOCALES.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}`}
          aria-current={l === locale ? "true" : undefined}
          className={l === locale ? "lang-active" : undefined}
        >
          {LABELS[l]}
        </Link>
      ))}
    </span>
  );
}
