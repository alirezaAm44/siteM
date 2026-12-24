import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, isLocale } from "@miandar/shared";

/**
 * "/" → "/{locale}" using Accept-Language (fa default).
 * "/{fa,ar,en}/…" → stamps x-mk-locale so the root layout (which does
 * not receive child-segment params) can set <html lang dir> correctly.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/") {
    const accept = request.headers.get("accept-language") ?? "";
    const preferred = accept
      .split(",")
      .map((part) => part.split(";")[0]?.trim().toLowerCase() ?? "")
      .find((tag) => LOCALES.some((l) => tag === l || tag.startsWith(`${l}-`)));
    const locale = preferred ? preferred.slice(0, 2) : DEFAULT_LOCALE;
    const url = request.nextUrl.clone();
    url.pathname = `/${isLocale(locale) ? locale : DEFAULT_LOCALE}`;
    return NextResponse.redirect(url);
  }

  const match = pathname.match(/^\/(fa|ar|en)(?:\/|$)/);
  if (match) {
    const headers = new Headers(request.headers);
    headers.set("x-mk-locale", match[1]!);
    return NextResponse.next({ request: { headers } });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/fa/:path*", "/ar/:path*", "/en/:path*"],
};
