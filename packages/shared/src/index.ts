/**
 * @miandar/shared — constants & types shared by web and api.
 * Phase 1 scope: locale definitions and the permission catalogue
 * (consumed by the Phase 2 identity/permissions module). No runtime
 * authorisation logic lives here; enforcement is server-side in the API.
 */

export const SERVICE_NAME = "miandar-khedmat" as const;

/* ------------------------------------------------------------------ */
/* Locales                                                             */
/* ------------------------------------------------------------------ */

export const LOCALES = ["fa", "ar", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "fa";

/** fa/ar are RTL; en is LTR (see docs/DESIGN_SYSTEM.md §5). */
export const LOCALE_DIRECTION: Record<Locale, "rtl" | "ltr"> = {
  fa: "rtl",
  ar: "rtl",
  en: "ltr",
};

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/* ------------------------------------------------------------------ */
/* Permission catalogue (docs/PERMISSIONS.md)                          */
/* ------------------------------------------------------------------ */

export const PERMISSION_RESOURCES = [
  "campaigns",
  "campaign_categories",
  "campaign_series",
  "donations",
  "expenses",
  "financial_documents",
  "financial_reports",
  "public_reports",
  "news",
  "pages",
  "media",
  "users",
  "translations",
  "settings",
  "audit_logs",
  "dashboard",
] as const;
export type PermissionResource = (typeof PERMISSION_RESOURCES)[number];

export const PERMISSION_ACTIONS = [
  "create",
  "read",
  "update",
  "delete",
  "approve",
  "publish",
  "export",
  "read_sensitive",
  "force_overwrite_manual",
  "manage_permissions",
  "reorder",
] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const PERMISSION_SCOPES = ["global", "category", "series", "campaign"] as const;
export type PermissionScopeType = (typeof PERMISSION_SCOPES)[number];

/** One (resource, action) pair that may be granted, with scoping rule. */
export interface PermissionDefinition {
  resource: PermissionResource;
  action: PermissionAction;
  /** "global" = organisation-wide only; "scoped" = may be campaign/series/category-scoped. */
  scoping: "global" | "scoped";
}

/**
 * The Phase-2 catalogue. Phase 1 only defines it (data + types) so the
 * Phase 2 permission engine and admin UI consume one source of truth.
 * Keep in sync with docs/PERMISSIONS.md §2 — changes need an ADR.
 */
export const PERMISSION_CATALOGUE: readonly PermissionDefinition[] = [
  { resource: "campaigns", action: "create", scoping: "scoped" },
  { resource: "campaigns", action: "read", scoping: "scoped" },
  { resource: "campaigns", action: "update", scoping: "scoped" },
  { resource: "campaigns", action: "delete", scoping: "scoped" },
  { resource: "campaigns", action: "publish", scoping: "scoped" },
  { resource: "campaign_categories", action: "create", scoping: "global" },
  { resource: "campaign_categories", action: "read", scoping: "global" },
  { resource: "campaign_categories", action: "update", scoping: "global" },
  { resource: "campaign_categories", action: "delete", scoping: "global" },
  { resource: "campaign_categories", action: "reorder", scoping: "global" },
  { resource: "campaign_series", action: "create", scoping: "global" },
  { resource: "campaign_series", action: "read", scoping: "scoped" },
  { resource: "campaign_series", action: "update", scoping: "scoped" },
  { resource: "campaign_series", action: "delete", scoping: "global" },
  { resource: "donations", action: "create", scoping: "scoped" },
  { resource: "donations", action: "read", scoping: "scoped" },
  { resource: "donations", action: "update", scoping: "scoped" },
  { resource: "donations", action: "export", scoping: "scoped" },
  { resource: "donations", action: "read_sensitive", scoping: "scoped" },
  { resource: "expenses", action: "create", scoping: "scoped" },
  { resource: "expenses", action: "read", scoping: "scoped" },
  { resource: "expenses", action: "update", scoping: "scoped" },
  { resource: "expenses", action: "approve", scoping: "scoped" },
  { resource: "expenses", action: "export", scoping: "scoped" },
  { resource: "financial_documents", action: "create", scoping: "scoped" },
  { resource: "financial_documents", action: "read", scoping: "scoped" },
  { resource: "financial_documents", action: "delete", scoping: "scoped" },
  { resource: "financial_reports", action: "create", scoping: "scoped" },
  { resource: "financial_reports", action: "read", scoping: "scoped" },
  { resource: "financial_reports", action: "approve", scoping: "scoped" },
  { resource: "financial_reports", action: "publish", scoping: "scoped" },
  { resource: "financial_reports", action: "export", scoping: "scoped" },
  { resource: "public_reports", action: "create", scoping: "scoped" },
  { resource: "public_reports", action: "read", scoping: "scoped" },
  { resource: "public_reports", action: "update", scoping: "scoped" },
  { resource: "public_reports", action: "approve", scoping: "scoped" },
  { resource: "public_reports", action: "publish", scoping: "scoped" },
  { resource: "news", action: "create", scoping: "global" },
  { resource: "news", action: "read", scoping: "global" },
  { resource: "news", action: "update", scoping: "global" },
  { resource: "news", action: "delete", scoping: "global" },
  { resource: "news", action: "publish", scoping: "global" },
  { resource: "pages", action: "create", scoping: "global" },
  { resource: "pages", action: "read", scoping: "global" },
  { resource: "pages", action: "update", scoping: "global" },
  { resource: "pages", action: "delete", scoping: "global" },
  { resource: "pages", action: "publish", scoping: "global" },
  { resource: "media", action: "create", scoping: "global" },
  { resource: "media", action: "read", scoping: "global" },
  { resource: "media", action: "delete", scoping: "global" },
  { resource: "users", action: "create", scoping: "global" },
  { resource: "users", action: "read", scoping: "global" },
  { resource: "users", action: "update", scoping: "global" },
  { resource: "users", action: "delete", scoping: "global" },
  { resource: "users", action: "manage_permissions", scoping: "global" },
  { resource: "translations", action: "update", scoping: "scoped" },
  { resource: "translations", action: "force_overwrite_manual", scoping: "global" },
  { resource: "settings", action: "read", scoping: "global" },
  { resource: "settings", action: "update", scoping: "global" },
  { resource: "audit_logs", action: "read", scoping: "scoped" },
  { resource: "audit_logs", action: "export", scoping: "scoped" },
  { resource: "dashboard", action: "read", scoping: "scoped" },
] as const;

export function isPermissionDefinition(
  resource: string,
  action: string,
): boolean {
  return PERMISSION_CATALOGUE.some(
    (d) => d.resource === resource && d.action === action,
  );
}
