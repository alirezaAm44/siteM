"use client";

/** Locale switcher per the supplied design: text links (English with a
 *  globe icon), active locale in primary green. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@miandar/shared";

const ORDER: Locale[] = ["en", "ar", "fa"];
const LABELS: Record<Locale, string> = {
  fa: "فارسی",
  ar: "العربية",
  en: "English",
};

function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.6 3 14.4 0 18M12 3c-3 3.6-3 14.4 0 18" />
    </svg>
  );
}

export default function LanguageSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname() ?? `/${locale}`;
  const rest = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "");
  return (
    <span className="lang-switcher" aria-label="Language">
      {ORDER.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}`}
          aria-current={l === locale ? "true" : undefined}
          className={l === locale ? "lang-active" : undefined}
        >
          {l === "en" ? (
            <>
              <GlobeIcon />
              English
            </>
          ) : (
            LABELS[l]
          )}
        </Link>
      ))}
    </span>
  );
}
