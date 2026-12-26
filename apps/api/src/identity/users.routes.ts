import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { PERMISSION_CATALOGUE, PERMISSION_RESOURCES, PERMISSION_ACTIONS, type PermissionScopeType } from "@miandar/shared";
import { writeAudit } from "../lib/audit.js";
import { ApiError } from "../lib/errors.js";
import { campaigns, campaignCategories, campaignSeries } from "../db/schema/campaigns.js";
import { permissionGrants, users } from "../db/schema/identity.js";
import { assertPasswordStrength, hashPassword } from "./passwords.js";
import { revokeAllUserSessions } from "./auth.service.js";
import {
  clientIp,
  requireAuth,
  requireCsrf,
  requireSuperOrPermitted,
  type AuthDeps,
} from "./guards.js";
import { actorMayGrant, catalogueDefinition, loadGrants } from "../permissions/engine.js";

/**
 * User & grant administration (Phase 2, PERMISSIONS.md §5–6).
 * Every mutation is audit-logged. Grant replacement validates the whole
 * set server-side: catalogue membership, scoping rule, scope-target
 * existence, and actor-may-grant (no granting beyond your own rights).
 */

type GrantInput = {
  resource: string;
  action: string;
  scopeType: PermissionScopeType;
  scopeId?: string | null;
};

function publicUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    isSuperAdmin: u.isSuperAdmin,
    isActive: u.isActive,
    mfaEnabled: Boolean(u.mfaEnabledAt),
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

async function grantDiffSummary(db: AuthDeps["db"], userId: string) {
  const rows = await db
    .select()
    .from(permissionGrants)
    .where(eq(permissionGrants.userId, userId));
  return rows.map((g) => `${g.resource}:${g.action}@${g.scopeType}${g.scopeId ? ":" + g.scopeId : ""}`);
}

async function assertScopeTargetExists(
  db: AuthDeps["db"],
  scopeType: string,
  scopeId: string,
): Promise<void> {
  let exists = false;
  if (scopeType === "campaign") {
    const [r] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.id, scopeId)).limit(1);
    exists = Boolean(r);
  } else if (scopeType === "category") {
    const [r] = await db.select({ id: campaignCategories.id }).from(campaignCategories).where(eq(campaignCategories.id, scopeId)).limit(1);
    exists = Boolean(r);
  } else if (scopeType === "series") {
    const [r] = await db.select({ id: campaignSeries.id }).from(campaignSeries).where(eq(campaignSeries.id, scopeId)).limit(1);
    exists = Boolean(r);
  }
  if (!exists) {
    throw new ApiError("VALIDATION", `Scope target not found for scopeType=${scopeType}`);
  }
}

export function registerUserRoutes(app: FastifyInstance, deps: AuthDeps): void {
  app.get("/api/v1/permissions/catalogue", { preHandler: [requireAuth] }, async () => ({
    resources: PERMISSION_RESOURCES,
    actions: PERMISSION_ACTIONS,
    catalogue: PERMISSION_CATALOGUE,
  }));

  app.get(
    "/api/v1/admin/users",
    { preHandler: [requireAuth] },
    async (request) => {
      requireSuperOrPermitted(request, "users", "read");
      const rows = await deps.db.select().from(users).orderBy(users.createdAt);
      return { items: rows.map(publicUser) };
    },
  );

  app.post<{ Body: { email: string; displayName: string; password: string; isSuperAdmin?: boolean } }>(
    "/api/v1/admin/users",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object",
          required: ["email", "displayName", "password"],
          additionalProperties: false,
          properties: {
            email: { type: "string", format: "email", maxLength: 254 },
            displayName: { type: "string", minLength: 1, maxLength: 120 },
            password: { type: "string", minLength: 12, maxLength: 256 },
            isSuperAdmin: { type: "boolean" },
          },
        },
      },
    },
    async (request, reply) => {
      requireSuperOrPermitted(request, "users", "create");
      if (request.body.isSuperAdmin && !request.authUser?.isSuperAdmin) {
        throw new ApiError("FORBIDDEN", "Only a super administrator can create another super administrator.");
      }
      assertPasswordStrength(request.body.password);
      const email = request.body.email.trim().toLowerCase();
      const [existing] = await deps.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (existing) throw new ApiError("CONFLICT", "A user with this email already exists.");
      const [row] = await deps.db
        .insert(users)
        .values({
          email,
          displayName: request.body.displayName,
          passwordHash: await hashPassword(request.body.password),
          isSuperAdmin: Boolean(request.body.isSuperAdmin),
        })
        .returning();
      await writeAudit(deps.db, {
        actorUserId: request.authUser!.id,
        action: "users.create",
        resource: "users",
        resourceId: row!.id,
        ip: clientIp(request),
      });
      return reply.status(201).send(publicUser(row!));
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/admin/users/:id",
    { preHandler: [requireAuth] },
    async (request) => {
      requireSuperOrPermitted(request, "users", "read");
      const [row] = await deps.db.select().from(users).where(eq(users.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "User not found.");
      return { ...publicUser(row), grants: await loadGrants(deps.db, row.id) };
    },
  );

  app.patch<{ Params: { id: string }; Body: { displayName?: string; isActive?: boolean; isSuperAdmin?: boolean; password?: string } }>(
    "/api/v1/admin/users/:id",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            displayName: { type: "string", minLength: 1, maxLength: 120 },
            isActive: { type: "boolean" },
            isSuperAdmin: { type: "boolean" },
            password: { type: "string", minLength: 12, maxLength: 256 },
          },
        },
      },
    },
    async (request) => {
      requireSuperOrPermitted(request, "users", "update");
      const targetId = request.params.id;
      const [target] = await deps.db.select().from(users).where(eq(users.id, targetId)).limit(1);
      if (!target) throw new ApiError("NOT_FOUND", "User not found.");

      const body = request.body;
      if (body.isSuperAdmin !== undefined && body.isSuperAdmin !== target.isSuperAdmin && !request.authUser?.isSuperAdmin) {
        throw new ApiError("FORBIDDEN", "Only a super administrator can change super-admin status.");
      }

      // Last-active-super-admin protection (PERMISSIONS.md §5).
      const removingSuper =
        target.isSuperAdmin && target.isActive &&
        (body.isSuperAdmin === false || body.isActive === false);
      if (removingSuper) {
        const supers = await deps.db.select({ id: users.id }).from(users).where(eq(users.isSuperAdmin, true));
        const activeSupers = [];
        for (const s of supers) {
          const [u] = await deps.db.select({ isActive: users.isActive }).from(users).where(eq(users.id, s.id)).limit(1);
          if (u?.isActive) activeSupers.push(s.id);
        }
        if (activeSupers.length <= 1) {
          throw new ApiError("CONFLICT", "Cannot demote or disable the last active super administrator.");
        }
      }

      const patch: Partial<typeof users.$inferSelect> = {};
      if (body.displayName !== undefined) patch.displayName = body.displayName;
      if (body.isActive !== undefined) patch.isActive = body.isActive;
      if (body.isSuperAdmin !== undefined) patch.isSuperAdmin = body.isSuperAdmin;
      if (body.password !== undefined) {
        assertPasswordStrength(body.password);
        patch.passwordHash = await hashPassword(body.password);
      }
      const changed = Object.keys(patch);
      if (changed.length === 0) throw new ApiError("VALIDATION", "No changes supplied.");

      await deps.db.update(users).set(patch).where(eq(users.id, targetId));
      if (body.isActive === false || body.password !== undefined) {
        await revokeAllUserSessions(deps.db, targetId);
      }
      await writeAudit(deps.db, {
        actorUserId: request.authUser!.id,
        action: "users.update",
        resource: "users",
        resourceId: targetId,
        metadata: { fields: changed },
        ip: clientIp(request),
      });
      const [updated] = await deps.db.select().from(users).where(eq(users.id, targetId)).limit(1);
      return publicUser(updated!);
    },
  );

  app.put<{ Params: { id: string }; Body: { grants: GrantInput[] } }>(
    "/api/v1/admin/users/:id/grants",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object",
          required: ["grants"],
          additionalProperties: false,
          properties: {
            grants: {
              type: "array",
              maxItems: 500,
              items: {
                type: "object",
                required: ["resource", "action", "scopeType"],
                additionalProperties: false,
                properties: {
                  resource: { type: "string", maxLength: 64 },
                  action: { type: "string", maxLength: 64 },
                  scopeType: { type: "string", enum: ["global", "category", "series", "campaign"] },
                  scopeId: { type: ["string", "null"], format: "uuid" },
                },
              },
            },
          },
        },
      },
    },
    async (request) => {
      requireSuperOrPermitted(request, "users", "manage_permissions");
      const targetId = request.params.id;
      const [target] = await deps.db.select({ id: users.id }).from(users).where(eq(users.id, targetId)).limit(1);
      if (!target) throw new ApiError("NOT_FOUND", "User not found.");

      const actorGrants = request.authGrants ?? [];
      const actorSuper = Boolean(request.authUser?.isSuperAdmin);

      // Validate the ENTIRE replacement set before touching the DB.
      const seen = new Set<string>();
      for (const g of request.body.grants) {
        const def = catalogueDefinition(g.resource, g.action);
        if (!def) {
          throw new ApiError("VALIDATION", `Unknown permission: ${g.resource}:${g.action}`);
        }
        if (def.scoping === "global" && g.scopeType !== "global") {
          throw new ApiError("VALIDATION", `${g.resource}:${g.action} is global-only`);
        }
        if (g.scopeType === "global" && g.scopeId) {
          throw new ApiError("VALIDATION", "Global grants must not carry a scopeId");
        }
        if (g.scopeType !== "global" && !g.scopeId) {
          throw new ApiError("VALIDATION", `Scoped grant ${g.resource}:${g.action} requires scopeId`);
        }
        const dupKey = `${g.resource}:${g.action}@${g.scopeType}:${g.scopeId ?? ""}`;
        if (seen.has(dupKey)) throw new ApiError("VALIDATION", `Duplicate grant: ${dupKey}`);
        seen.add(dupKey);
        if (g.scopeId) await assertScopeTargetExists(deps.db, g.scopeType, g.scopeId);
        if (!actorMayGrant(actorGrants, actorSuper, { ...g, scopeId: g.scopeId ?? null })) {
          throw new ApiError("FORBIDDEN", `You may not grant: ${dupKey}`);
        }
      }

      const before = await grantDiffSummary(deps.db, targetId);
      await deps.db.delete(permissionGrants).where(eq(permissionGrants.userId, targetId));
      for (const g of request.body.grants) {
        await deps.db.insert(permissionGrants).values({
          userId: targetId,
          resource: g.resource,
          action: g.action,
          scopeType: g.scopeType,
          scopeId: g.scopeId ?? null,
          createdById: request.authUser!.id,
        });
      }
      const after = await grantDiffSummary(deps.db, targetId);
      await writeAudit(deps.db, {
        actorUserId: request.authUser!.id,
        action: "users.grants_replace",
        resource: "users",
        resourceId: targetId,
        metadata: { before, after },
        ip: clientIp(request),
      });
      return { grants: await loadGrants(deps.db, targetId) };
    },
  );
}
