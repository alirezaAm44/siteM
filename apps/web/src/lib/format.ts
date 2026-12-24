import type { Locale } from "@miandar/shared";

/**
 * Locale-aware number/date formatting for the public site.
 * fa-IR renders Jalali dates + Persian digits via Intl (verified);
 * ar-EG renders Arabic-Indic digits; en-US Gregorian + Latin digits.
 */
const TAGS: Record<Locale, string> = {
  fa: "fa-IR",
  ar: "ar-EG",
  en: "en-US",
};

export function localeTag(locale: Locale): string {
  return TAGS[locale];
}

/** Formats an integer-minor amount (string or number) for display. */
export function fmtMinor(locale: Locale, minor: string | number | bigint): string {
  try {
    return new Intl.NumberFormat(TAGS[locale]).format(BigInt(minor));
  } catch {
    return new Intl.NumberFormat(TAGS[locale]).format(Number(minor));
  }
}

export function fmtNum(locale: Locale, n: number): string {
  return new Intl.NumberFormat(TAGS[locale]).format(n);
}

export function currencyLabel(locale: Locale): string {
  return locale === "fa" ? "ریال" : locale === "ar" ? "ريال" : "Rial";
}

export function fmtDate(locale: Locale, iso: string | Date | null): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(TAGS[locale], { dateStyle: "medium" }).format(d);
}

export function fmtYear(locale: Locale): string {
  return new Intl.DateTimeFormat(TAGS[locale], { year: "numeric" }).format(new Date());
}

export function remainingMinor(collected: string, target: string): string {
  try {
    const diff = BigInt(target) - BigInt(collected);
    return String(diff > 0n ? diff : 0n);
  } catch {
    return "0";
  }
}

/** Media variant URL (web is same-origin; Next rewrites proxy to the API). */
export function mediaUrl(mediaId: string, variant: "thumb" | "card" | "hero" | "original" = "card"): string {
  return `/api/v1/public/media/${mediaId}/${variant}`;
}
