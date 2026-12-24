import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  PERMISSION_CATALOGUE,
  type PermissionAction,
  type PermissionResource,
  type PermissionScopeType,
} from "@miandar/shared";
import type { Database } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { permissionGrants } from "../db/schema/identity.js";

/**
 * Permission engine (docs/PERMISSIONS.md) — the Phase-2 security core.
 * Pure resolution helpers + one scope-condition builder used by every
 * scoped repository query. Deny by default; super-admin bypass is audited
 * by callers. Frontend hiding is never consulted here.
 */

export interface Grant {
  resource: string;
  action: string;
  scopeType: string;
  scopeId: string | null;
}

export interface CampaignScopeRef {
  campaignId: string;
  seriesId: string | null;
  categoryId: string;
}

export async function loadGrants(db: Database, userId: string): Promise<Grant[]> {
  const rows = await db
    .select({
      resource: permissionGrants.resource,
      action: permissionGrants.action,
      scopeType: permissionGrants.scopeType,
      scopeId: permissionGrants.scopeId,
    })
    .from(permissionGrants)
    .where(eq(permissionGrants.userId, userId));
  return rows;
}

export function catalogueDefinition(resource: string, action: string) {
  return PERMISSION_CATALOGUE.find(
    (d) => d.resource === resource && d.action === action,
  );
}

export function hasGlobalGrant(
  grants: Grant[],
  resource: PermissionResource,
  action: PermissionAction,
): boolean {
  return grants.some(
    (g) =>
      g.resource === resource && g.action === action && g.scopeType === "global",
  );
}

/** Does any grant allow (resource, action) for this campaign scope ref? */
export function campaignScopeAllows(
  grants: Grant[],
  isSuperAdmin: boolean,
  resource: PermissionResource,
  action: PermissionAction,
  campaign: CampaignScopeRef,
): boolean {
  if (isSuperAdmin) return true;
  return grants.some((g) => {
    if (g.resource !== resource || g.action !== action) return false;
    if (g.scopeType === "global") return true;
    if (g.scopeType === "campaign") return g.scopeId === campaign.campaignId;
    if (g.scopeType === "series") return g.scopeId === campaign.seriesId;
    if (g.scopeType === "category") return g.scopeId === campaign.categoryId;
    return false;
  });
}

export function canWithCampaign(
  grants: Grant[],
  isSuperAdmin: boolean,
  resource: PermissionResource,
  action: PermissionAction,
  campaign: CampaignScopeRef | null,
): boolean {
  if (isSuperAdmin) return true;
  if (hasGlobalGrant(grants, resource, action)) return true;
  if (!campaign) return false;
  return campaignScopeAllows(grants, isSuperAdmin, resource, action, campaign);
}

export function assertCan(
  grants: Grant[],
  isSuperAdmin: boolean,
  resource: PermissionResource,
  action: PermissionAction,
  campaign: CampaignScopeRef | null = null,
): void {
  if (!canWithCampaign(grants, isSuperAdmin, resource, action, campaign)) {
    throw new ApiError(
      "FORBIDDEN",
      `Missing permission: ${resource}:${action}`,
    );
  }
}

/**
 * SQL scope fragment for campaign-scoped list/aggregate queries.
 * Returns undefined = unrestricted (super-admin or global grant).
 * Otherwise restricts to granted campaign/series/category ids; empty
 * grant set yields `false` (matches nothing) — never "no filter".
 * Provide whichever columns exist on the queried/joined table.
 */
export function campaignScopeCondition(
  grants: Grant[],
  isSuperAdmin: boolean,
  resource: PermissionResource,
  action: PermissionAction,
  cols: {
    campaignIdCol?: AnyPgColumn;
    seriesIdCol?: AnyPgColumn;
    categoryIdCol?: AnyPgColumn;
  },
): SQL | undefined {
  if (isSuperAdmin || hasGlobalGrant(grants, resource, action)) return undefined;

  const campaignIds: string[] = [];
  const seriesIds: string[] = [];
  const categoryIds: string[] = [];
  for (const g of grants) {
    if (g.resource !== resource || g.action !== action) continue;
    if (g.scopeType === "campaign" && g.scopeId) campaignIds.push(g.scopeId);
    if (g.scopeType === "series" && g.scopeId) seriesIds.push(g.scopeId);
    if (g.scopeType === "category" && g.scopeId) categoryIds.push(g.scopeId);
  }

  const parts: SQL[] = [];
  if (campaignIds.length > 0 && cols.campaignIdCol) {
    parts.push(inArray(cols.campaignIdCol, campaignIds));
  }
  if (seriesIds.length > 0 && cols.seriesIdCol) {
    parts.push(inArray(cols.seriesIdCol, seriesIds));
  }
  if (categoryIds.length > 0 && cols.categoryIdCol) {
    parts.push(inArray(cols.categoryIdCol, categoryIds));
  }
  if (parts.length === 0) return sql`false`;
  return parts.length === 1 ? parts[0] : or(...parts);
}

/** Combine an optional scope condition with other where-conditions. */
export function andConditions(...conds: (SQL | undefined)[]): SQL | undefined {
  const present = conds.filter((c): c is SQL => c !== undefined);
  if (present.length === 0) return undefined;
  if (present.length === 1) return present[0];
  return and(...present);
}

/**
 * Can the actor grant `target`? Super-admin: anything. Others must hold
 * manage_permissions and only grant definitions/scopes they themselves
 * hold at equal-or-wider scope (global ⊃ scoped; same-id scoped ⊃ itself).
 */
export function actorMayGrant(
  actorGrants: Grant[],
  actorIsSuper: boolean,
  target: { resource: string; action: string; scopeType: PermissionScopeType; scopeId: string | null },
): boolean {
  if (actorIsSuper) return true;
  if (!hasGlobalGrant(actorGrants, "users", "manage_permissions")) return false;
  return actorGrants.some((g) => {
    if (g.resource !== target.resource || g.action !== target.action) return false;
    if (g.scopeType === "global") return true;
    return g.scopeType === target.scopeType && g.scopeId === target.scopeId;
  });
}

export { sql };
export type { PermissionResource, PermissionAction, PermissionScopeType };
