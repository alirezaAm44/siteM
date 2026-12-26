import { desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { ApiError } from "../lib/errors.js";
import { campaigns } from "../db/schema/campaigns.js";
import { donations, expenses } from "../db/schema/finance.js";
import { auditLogs } from "../db/schema/audit.js";
import {
  andConditions,
  campaignScopeCondition,
} from "../permissions/engine.js";
import { requireAuth, type AuthDeps } from "../identity/guards.js";

/**
 * Admin dashboard summary (Phase 2 basic; charts land Phase 4).
 * Every number is computed inside the caller's permission scope
 * (docs/PERMISSIONS.md §3) — aggregates never leak out-of-scope rows.
 */

function toCount(v: unknown): number {
  return typeof v === "number" ? v : Number(v ?? 0);
}
function toMinor(v: unknown): string {
  return String(v ?? 0);
}

export function registerDashboardRoutes(app: FastifyInstance, deps: AuthDeps): void {
  app.get(
    "/api/v1/admin/dashboard/summary",
    { preHandler: [requireAuth] },
    async (request) => {
      const user = request.authUser!;
      const grants = request.authGrants ?? [];
      const isSuper = user.isSuperAdmin;
      const hasDashboard =
        isSuper ||
        grants.some((g) => g.resource === "dashboard" && g.action === "read");
      if (!hasDashboard) {
        throw new ApiError("FORBIDDEN", "Missing permission: dashboard:read");
      }
      const db = deps.db;

      const campaignCond = campaignScopeCondition(grants, isSuper, "campaigns", "read", {
        campaignIdCol: campaigns.id,
        seriesIdCol: campaigns.seriesId,
        categoryIdCol: campaigns.categoryId,
      });
      const donationCond = campaignScopeCondition(grants, isSuper, "donations", "read", {
        campaignIdCol: donations.campaignId,
        seriesIdCol: campaigns.seriesId,
        categoryIdCol: campaigns.categoryId,
      });
      const expenseCond = campaignScopeCondition(grants, isSuper, "expenses", "read", {
        campaignIdCol: expenses.campaignId,
        seriesIdCol: campaigns.seriesId,
        categoryIdCol: campaigns.categoryId,
      });

      const [campaignStats] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where ${campaigns.status} = 'active')::int`,
        })
        .from(campaigns)
        .where(campaignCond);

      const [donationStats] = await db
        .select({
          confirmedCount: sql<number>`count(*)::int`,
          confirmedTotalMinor: sql`coalesce(sum(${donations.amountMinor}), 0)`,
        })
        .from(donations)
        .innerJoin(campaigns, eq(donations.campaignId, campaigns.id))
        .where(
          andConditions(
            eq(donations.status, "confirmed"),
            donationCond,
          ),
        );

      const [expenseStats] = await db
        .select({
          approvedCount: sql<number>`count(*)::int`,
          approvedTotalMinor: sql`coalesce(sum(${expenses.amountMinor}), 0)`,
        })
        .from(expenses)
        .innerJoin(campaigns, eq(expenses.campaignId, campaigns.id))
        .where(andConditions(eq(expenses.status, "approved"), expenseCond));

      const recentCampaigns = await db
        .select({
          id: campaigns.id,
          slug: campaigns.slug,
          status: campaigns.status,
          targetMinor: campaigns.targetMinor,
          currency: campaigns.currency,
          createdAt: campaigns.createdAt,
        })
        .from(campaigns)
        .where(campaignCond)
        .orderBy(desc(campaigns.createdAt))
        .limit(5);

      // Recent activity: own actions always; campaign-scoped actions only
      // when the caller holds any campaign-scoped grant (campaign_id filter
      // applies the union of their scopes via campaigns:read condition is
      // approximate — global viewers see all; scoped viewers see rows whose
      // campaign_id is in their scope OR null-campaign organisational rows
      // only if they hold a global grant for the resource).
      const auditCond = campaignScopeCondition(grants, isSuper, "campaigns", "read", {
        campaignIdCol: auditLogs.campaignId,
      });
      const recentAudit = await db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          resource: auditLogs.resource,
          resourceId: auditLogs.resourceId,
          campaignId: auditLogs.campaignId,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(isSuper ? undefined : auditCond)
        .orderBy(desc(auditLogs.createdAt))
        .limit(10);

      return {
        campaigns: {
          total: toCount(campaignStats?.total),
          active: toCount(campaignStats?.active),
        },
        donations: {
          confirmedCount: toCount(donationStats?.confirmedCount),
          confirmedTotalMinor: toMinor(donationStats?.confirmedTotalMinor),
        },
        expenses: {
          approvedCount: toCount(expenseStats?.approvedCount),
          approvedTotalMinor: toMinor(expenseStats?.approvedTotalMinor),
        },
        recentCampaigns: recentCampaigns.map((c) => ({
          ...c,
          targetMinor: String(c.targetMinor),
        })),
        recentActivity: recentAudit,
      };
    },
  );
}
