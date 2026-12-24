/**
 * Browser API client (same-origin; Next.js rewrites proxy /api/* to the API
 * service — see next.config.ts). CSRF tokens are double-submit cookies:
 * read `mk_csrf` from document.cookie and echo it as `x-csrf-token` on
 * mutating requests (server enforces this independently).
 */

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)mk_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]!) : null;
}

export async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCsrfCookie();
  if (existing) return existing;
  await fetch("/api/v1/auth/csrf", { credentials: "same-origin" }).catch(() => undefined);
  return readCsrfCookie();
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  /** Set false for pre-session endpoints (login, password reset…). */
  csrf?: boolean;
  /** Pass an already-built FormData body without JSON encoding (uploads). */
  rawFormData?: boolean;
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = {};
  let bodyStr: string | FormData | undefined;
  if (options.body !== undefined) {
    if (options.rawFormData && typeof FormData !== "undefined" && options.body instanceof FormData) {
      bodyStr = options.body; // browser sets multipart boundary itself
    } else {
      headers["Content-Type"] = "application/json";
      bodyStr = JSON.stringify(options.body);
    }
  }
  if (method !== "GET" && options.csrf !== false) {
    const token = await ensureCsrfToken();
    if (token) headers["x-csrf-token"] = token;
  }
  const init: RequestInit = { method, headers, credentials: "same-origin" };
  if (bodyStr !== undefined) init.body = bodyStr;
  const res = await fetch(path, init);
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const err = (parsed as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(res.status, err?.message ?? `Request failed (${res.status})`, err?.code);
  }
  return parsed as T;
}
