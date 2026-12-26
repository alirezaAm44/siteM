import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { isLocale, type Locale } from "@miandar/shared";
import { writeAudit } from "../lib/audit.js";
import { ApiError } from "../lib/errors.js";
import { sanitizeHtml } from "../lib/sanitize.js";
import {
  campaignTranslations,
  campaigns,
  campaignCategories,
  campaignSeries,
  campaignMedia,
  categoryTranslations,
  seriesTranslations,
} from "../db/schema/campaigns.js";
import { donations, financialAdjustments } from "../db/schema/finance.js";
import { mediaAssets } from "../db/schema/media.js";
import { publicReports } from "../db/schema/cms.js";
import {
  clientIp,
  requireAuth,
  requireCsrf,
  type AuthDeps,
} from "../identity/guards.js";
import {
  campaignScopeAllows,
  campaignScopeCondition,
  canWithCampaign,
  type CampaignScopeRef,
  type Grant,
} from "../permissions/engine.js";
import type { MachineTranslator } from "../i18n/translator.js";
import { autoTranslateCampaign, sourceHashOf } from "../i18n/translator.js";

/**
 * Campaign management (Phase 3): dynamic categories, series, campaigns,
 * translations (manual-lock), gallery links, computed confirmed-only
 * totals, and the public read API. All admin routes are scope-checked
 * server-side; single out-of-scope campaign records answer 404.
 */

export interface CampaignRouteDeps extends AuthDeps {
  translator: MachineTranslator;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function assertSlug(slug: unknown): string {
  if (typeof slug !== "string" || !SLUG_RE.test(slug) || slug.length > 80) {
    throw new ApiError("VALIDATION", "Slug must be lowercase letters/digits with single hyphens (max 80 chars).");
  }
  return slug;
}

function parseLocale(value: unknown, fallback: Locale = "fa"): Locale {
  if (typeof value === "string" && isLocale(value)) return value;
  return fallback;
}

function campaignRef(c: typeof campaigns.$inferSelect): CampaignScopeRef {
  return { campaignId: c.id, seriesId: c.seriesId, categoryId: c.categoryId };
}

async function loadCampaignOr404(db: AuthDeps["db"], idOrSlug: string, bySlug = false) {
  const [row] = await db
    .select()
    .from(campaigns)
    .where(bySlug ? eq(campaigns.slug, idOrSlug) : eq(campaigns.id, idOrSlug))
    .limit(1);
  if (!row) throw new ApiError("NOT_FOUND", "Campaign not found.");
  return row;
}

type CampaignResource =
  | "campaigns" | "donations" | "expenses"
  | "financial_documents" | "financial_reports" | "public_reports";

/**
 * Two-step scoped authorisation for single-campaign objects:
 * permitted action -> proceed; readable but not permitted -> 403;
 * not even readable -> 404 (no existence oracle, PERMISSIONS.md §3).
 */
function assertCampaignVisible(
  requestUser: { isSuperAdmin: boolean },
  grants: Grant[],
  resource: CampaignResource,
  action: string,
  campaign: typeof campaigns.$inferSelect,
): void {
  const ref = campaignRef(campaign);
  if (canWithCampaign(grants, requestUser.isSuperAdmin, resource, action as never, ref)) return;
  const readable =
    canWithCampaign(grants, requestUser.isSuperAdmin, resource, "read" as never, ref) ||
    canWithCampaign(grants, requestUser.isSuperAdmin, "campaigns", "read", ref);
  if (readable) {
    throw new ApiError("FORBIDDEN", `Missing permission: ${resource}:${action}`);
  }
  throw new ApiError("NOT_FOUND", "Campaign not found.");
}

/** Effective confirmed total: confirmed donations + their adjustments (Phase 4 rules, computed here from day one). */
export async function campaignCollectedMinor(
  db: AuthDeps["db"],
  campaignId: string,
): Promise<bigint> {
  const [row] = await db
    .select({ total: sql`coalesce(sum(${donations.amountMinor}),0)` })
    .from(donations)
    .where(and(eq(donations.campaignId, campaignId), eq(donations.status, "confirmed")));
  const base = BigInt(String(row?.total ?? "0"));
  const [adj] = await db
    .select({ total: sql`coalesce(sum(${financialAdjustments.deltaMinor}),0)` })
    .from(financialAdjustments)
    .innerJoin(donations, eq(financialAdjustments.subjectId, donations.id))
    .where(
      and(
        eq(financialAdjustments.subjectType, "donation"),
        eq(donations.campaignId, campaignId),
        eq(donations.status, "confirmed"),
      ),
    );
  const adjTotal = BigInt(String(adj?.total ?? "0"));
  const total = base + adjTotal;
  return total > 0n ? total : 0n;
}

export function progressPercent(collected: bigint, target: bigint): number {
  if (target <= 0n) return 0;
  const pct = Number((collected * 100n) / target);
  return Math.min(100, Math.max(0, pct));
}

async function translatedTitle(
  db: AuthDeps["db"],
  campaignId: string,
  locale: Locale,
): Promise<{ title: string; summary: string | null; descriptionHtml: string | null; locale: Locale } | null> {
  const rows = await db
    .select()
    .from(campaignTranslations)
    .where(eq(campaignTranslations.campaignId, campaignId));
  const byLocale = new Map(rows.map((r) => [r.locale, r]));
  const pick = byLocale.get(locale) ?? byLocale.get("fa");
  if (!pick) return null;
  return {
    title: pick.title,
    summary: pick.summary,
    descriptionHtml: pick.descriptionHtml,
    locale: pick.locale as Locale,
  };
}

async function publicCampaignSummary(
  db: AuthDeps["db"],
  c: typeof campaigns.$inferSelect,
  locale: Locale,
) {
  const tr = await translatedTitle(db, c.id, locale);
  const collected = await campaignCollectedMinor(db, c.id);
  let featuredPath: string | null = null;
  if (c.featuredMediaId) {
    const [m] = await db
      .select({ relativePath: mediaAssets.relativePath })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, c.featuredMediaId))
      .limit(1);
    featuredPath = m?.relativePath ?? null;
  }
  return {
    id: c.id,
    slug: c.slug,
    title: tr?.title ?? c.slug,
    summary: tr?.summary ?? null,
    locale: tr?.locale ?? locale,
    categoryId: c.categoryId,
    seriesId: c.seriesId,
    locationText: c.locationText,
    featuredMediaPath: featuredPath,
    featuredMediaId: c.featuredMediaId,
    targetMinor: String(c.targetMinor),
    currency: c.currency,
    collectedMinor: String(collected),
    progressPercent: progressPercent(collected, c.targetMinor),
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    status: c.status,
  };
}

const PUBLIC_VISIBLE_STATUSES = ["active", "paused", "completed"] as const;

export function registerCampaignRoutes(app: FastifyInstance, deps: CampaignRouteDeps): void {
  const db = deps.db;

  /* ----------------------------- Categories ----------------------------- */
  app.get("/api/v1/admin/campaign-categories", { preHandler: [requireAuth] }, async (request) => {
    const grants = request.authGrants ?? [];
    if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_categories" && g.action === "read" && g.scopeType === "global")) {
      throw new ApiError("FORBIDDEN", "Missing permission: campaign_categories:read");
    }
    const rows = await db.select().from(campaignCategories).orderBy(asc(campaignCategories.sortOrder));
    const out = [];
    for (const r of rows) {
      const trs = await db.select().from(categoryTranslations).where(eq(categoryTranslations.categoryId, r.id));
      out.push({ ...r, translations: trs });
    }
    return { items: out };
  });

  app.post<{ Body: { slug: string; sortOrder?: number; translations?: Array<{ locale: string; name: string; description?: string | null }> } }>(
    "/api/v1/admin/campaign-categories",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object", required: ["slug"], additionalProperties: false,
          properties: {
            slug: { type: "string", maxLength: 80 },
            iconMediaId: { type: ["string", "null"], format: "uuid" },
            imageMediaId: { type: ["string", "null"], format: "uuid" },
            sortOrder: { type: "integer" },
            isActive: { type: "boolean" },
            translations: {
              type: "array",
              items: {
                type: "object", required: ["locale", "name"], additionalProperties: false,
                properties: {
                  locale: { type: "string", enum: ["fa", "ar", "en"] },
                  name: { type: "string", minLength: 1, maxLength: 200 },
                  description: { type: ["string", "null"], maxLength: 1000 },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const grants = request.authGrants ?? [];
      if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_categories" && g.action === "create" && g.scopeType === "global")) {
        throw new ApiError("FORBIDDEN", "Missing permission: campaign_categories:create");
      }
      const slug = assertSlug(request.body.slug);
      const [existing] = await db.select({ id: campaignCategories.id }).from(campaignCategories).where(eq(campaignCategories.slug, slug)).limit(1);
      if (existing) throw new ApiError("CONFLICT", "Category slug already exists.");
      const [row] = await db.insert(campaignCategories).values({
        slug,
        sortOrder: request.body.sortOrder ?? 0,
      }).returning();
      for (const tr of request.body.translations ?? []) {
        await db.insert(categoryTranslations).values({
          categoryId: row!.id,
          locale: tr.locale,
          name: tr.name,
          description: tr.description ?? null,
          translationStatus: tr.locale === "fa" ? "source" : "manual",
          isManualLocked: tr.locale !== "fa",
        });
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaign_categories.create", resource: "campaign_categories", resourceId: row!.id, ip: clientIp(request) });
      return reply.status(201).send(row);
    },
  );

  app.patch<{ Params: { id: string }; Body: { slug?: string; sortOrder?: number; isActive?: boolean; iconMediaId?: string | null; imageMediaId?: string | null } }>(
    "/api/v1/admin/campaign-categories/:id",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const grants = request.authGrants ?? [];
      if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_categories" && g.action === "update" && g.scopeType === "global")) {
        throw new ApiError("FORBIDDEN", "Missing permission: campaign_categories:update");
      }
      const [row] = await db.select().from(campaignCategories).where(eq(campaignCategories.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "Category not found.");
      const b = request.body;
      const patch: Partial<typeof campaignCategories.$inferSelect> = {};
      if (b.slug !== undefined) patch.slug = assertSlug(b.slug);
      if (b.sortOrder !== undefined) patch.sortOrder = b.sortOrder;
      if (b.isActive !== undefined) patch.isActive = b.isActive;
      if (b.iconMediaId !== undefined) patch.iconMediaId = b.iconMediaId;
      if (b.imageMediaId !== undefined) patch.imageMediaId = b.imageMediaId;
      await db.update(campaignCategories).set(patch).where(eq(campaignCategories.id, row.id));
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaign_categories.update", resource: "campaign_categories", resourceId: row.id, metadata: { fields: Object.keys(patch) }, ip: clientIp(request) });
      const [updated] = await db.select().from(campaignCategories).where(eq(campaignCategories.id, row.id)).limit(1);
      return updated;
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/admin/campaign-categories/:id",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const grants = request.authGrants ?? [];
      if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_categories" && g.action === "delete" && g.scopeType === "global")) {
        throw new ApiError("FORBIDDEN", "Missing permission: campaign_categories:delete");
      }
      const [row] = await db.select().from(campaignCategories).where(eq(campaignCategories.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "Category not found.");
      const [withCampaigns] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.categoryId, row.id)).limit(1);
      if (withCampaigns) throw new ApiError("CONFLICT", "Category has campaigns and cannot be deleted. Disable it instead.");
      await db.delete(categoryTranslations).where(eq(categoryTranslations.categoryId, row.id));
      await db.delete(campaignCategories).where(eq(campaignCategories.id, row.id));
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaign_categories.delete", resource: "campaign_categories", resourceId: row.id, ip: clientIp(request) });
      return { ok: true };
    },
  );

  app.put<{ Params: { id: string; locale: string }; Body: { name: string; description?: string | null } }>(
    "/api/v1/admin/campaign-categories/:id/translations/:locale",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const locale = parseLocale(request.params.locale);
      const grants = request.authGrants ?? [];
      if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_categories" && g.action === "update" && g.scopeType === "global")) {
        throw new ApiError("FORBIDDEN", "Missing permission: campaign_categories:update");
      }
      const [cat] = await db.select().from(campaignCategories).where(eq(campaignCategories.id, request.params.id)).limit(1);
      if (!cat) throw new ApiError("NOT_FOUND", "Category not found.");
      const values = {
        categoryId: cat.id, locale, name: request.body.name,
        description: request.body.description ?? null,
        translationStatus: locale === "fa" ? "source" : "manual",
        isManualLocked: locale !== "fa",
      };
      const [existing] = await db.select().from(categoryTranslations)
        .where(and(eq(categoryTranslations.categoryId, cat.id), eq(categoryTranslations.locale, locale))).limit(1);
      if (existing) {
        await db.update(categoryTranslations).set(values).where(and(eq(categoryTranslations.categoryId, cat.id), eq(categoryTranslations.locale, locale)));
      } else {
        await db.insert(categoryTranslations).values(values);
      }
      return { ok: true };
    },
  );

  /* ------------------------------- Series ------------------------------- */
  app.get("/api/v1/admin/campaign-series", { preHandler: [requireAuth] }, async (request) => {
    const grants = request.authGrants ?? [];
    if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_series" && g.action === "read")) {
      throw new ApiError("FORBIDDEN", "Missing permission: campaign_series:read");
    }
    const rows = await db.select().from(campaignSeries).orderBy(asc(campaignSeries.createdAt));
    const out = [];
    for (const r of rows) {
      const trs = await db.select().from(seriesTranslations).where(eq(seriesTranslations.seriesId, r.id));
      out.push({ ...r, translations: trs });
    }
    return { items: out };
  });

  app.post<{ Body: { slug: string; translations?: Array<{ locale: string; name: string; description?: string | null }> } }>(
    "/api/v1/admin/campaign-series",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      const grants = request.authGrants ?? [];
      if (!request.authUser?.isSuperAdmin && !grants.some((g) => g.resource === "campaign_series" && g.action === "create" && g.scopeType === "global")) {
        throw new ApiError("FORBIDDEN", "Missing permission: campaign_series:create");
      }
      const slug = assertSlug(request.body.slug);
      const [existing] = await db.select({ id: campaignSeries.id }).from(campaignSeries).where(eq(campaignSeries.slug, slug)).limit(1);
      if (existing) throw new ApiError("CONFLICT", "Series slug already exists.");
      const [row] = await db.insert(campaignSeries).values({ slug }).returning();
      for (const tr of request.body.translations ?? []) {
        await db.insert(seriesTranslations).values({
          seriesId: row!.id, locale: tr.locale, name: tr.name, description: tr.description ?? null,
          translationStatus: tr.locale === "fa" ? "source" : "manual", isManualLocked: tr.locale !== "fa",
        });
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaign_series.create", resource: "campaign_series", resourceId: row!.id, ip: clientIp(request) });
      return reply.status(201).send(row);
    },
  );

  /* ------------------------------ Campaigns ----------------------------- */
  const campaignBody = {
    type: "object", required: ["slug", "categoryId", "targetMinor"], additionalProperties: false,
    properties: {
      slug: { type: "string", maxLength: 80 },
      categoryId: { type: "string", format: "uuid" },
      seriesId: { type: ["string", "null"], format: "uuid" },
      featuredMediaId: { type: ["string", "null"], format: "uuid" },
      targetMinor: { type: "string", pattern: "^[0-9]+$" },
      currency: { type: "string", minLength: 3, maxLength: 3 },
      startsAt: { type: ["string", "null"], format: "date-time" },
      endsAt: { type: ["string", "null"], format: "date-time" },
      locationText: { type: ["string", "null"], maxLength: 200 },
      internalNotes: { type: ["string", "null"], maxLength: 5000 },
      sortOrder: { type: "integer" },
    },
  } as const;

  function canCreateInScope(grants: Grant[], isSuper: boolean, target: { categoryId: string; seriesId: string | null }): boolean {
    if (isSuper) return true;
    return grants.some((g) => {
      if (g.resource !== "campaigns" || g.action !== "create") return false;
      if (g.scopeType === "global") return true;
      if (g.scopeType === "category") return g.scopeId === target.categoryId;
      if (g.scopeType === "series") return target.seriesId !== null && g.scopeId === target.seriesId;
      return false;
    });
  }

  app.get("/api/v1/admin/campaigns", { preHandler: [requireAuth] }, async (request) => {
    const grants = request.authGrants ?? [];
    const cond = campaignScopeCondition(grants, Boolean(request.authUser?.isSuperAdmin), "campaigns", "read", {
      campaignIdCol: campaigns.id, seriesIdCol: campaigns.seriesId, categoryIdCol: campaigns.categoryId,
    });
    const rows = await db.select().from(campaigns).where(cond).orderBy(desc(campaigns.createdAt)).limit(200);
    const items = [];
    for (const r of rows) {
      const collected = await campaignCollectedMinor(db, r.id);
      items.push({ ...r, targetMinor: String(r.targetMinor), collectedMinor: String(collected), progressPercent: progressPercent(collected, r.targetMinor) });
    }
    return { items };
  });

  app.post<{ Body: { slug: string; categoryId: string; seriesId?: string | null; featuredMediaId?: string | null; targetMinor: string; currency?: string; startsAt?: string | null; endsAt?: string | null; locationText?: string | null; internalNotes?: string | null; sortOrder?: number; translation?: { title: string; summary?: string | null; descriptionHtml?: string | null } } }>(
    "/api/v1/admin/campaigns",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: { body: { ...campaignBody, properties: { ...campaignBody.properties, translation: { type: "object", required: ["title"], additionalProperties: false, properties: { title: { type: "string", minLength: 1, maxLength: 300 }, summary: { type: ["string", "null"], maxLength: 1000 }, descriptionHtml: { type: ["string", "null"], maxLength: 100000 } } } } } },
    },
    async (request, reply) => {
      const b = request.body;
      const slug = assertSlug(b.slug);
      if (!canCreateInScope(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), { categoryId: b.categoryId, seriesId: b.seriesId ?? null })) {
        throw new ApiError("FORBIDDEN", "Missing permission: campaigns:create in this scope");
      }
      const [cat] = await db.select({ id: campaignCategories.id }).from(campaignCategories).where(eq(campaignCategories.id, b.categoryId)).limit(1);
      if (!cat) throw new ApiError("VALIDATION", "categoryId does not exist.");
      if (b.seriesId) {
        const [s] = await db.select({ id: campaignSeries.id }).from(campaignSeries).where(eq(campaignSeries.id, b.seriesId)).limit(1);
        if (!s) throw new ApiError("VALIDATION", "seriesId does not exist.");
      }
      const [dup] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
      if (dup) throw new ApiError("CONFLICT", "Campaign slug already exists.");
      const startsAt = b.startsAt ? new Date(b.startsAt) : null;
      const endsAt = b.endsAt ? new Date(b.endsAt) : null;
      if (startsAt && endsAt && endsAt <= startsAt) throw new ApiError("VALIDATION", "endsAt must be after startsAt.");
      const [row] = await db.insert(campaigns).values({
        slug, categoryId: b.categoryId, seriesId: b.seriesId ?? null,
        featuredMediaId: b.featuredMediaId ?? null,
        targetMinor: BigInt(b.targetMinor),
        currency: (b.currency ?? "IRR").toUpperCase(),
        startsAt, endsAt,
        locationText: b.locationText ?? null, internalNotes: b.internalNotes ?? null,
        sortOrder: b.sortOrder ?? 0, status: "draft",
      }).returning();
      if (b.translation) {
        const content = { title: b.translation.title, summary: b.translation.summary ?? null, descriptionHtml: sanitizeHtml(b.translation.descriptionHtml) };
        await db.insert(campaignTranslations).values({
          campaignId: row!.id, locale: "fa", ...content,
          translationStatus: "source", isManualLocked: false, sourceHash: sourceHashOf(content),
        });
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaigns.create", resource: "campaigns", resourceId: row!.id, campaignId: row!.id, ip: clientIp(request) });
      return reply.status(201).send({ ...row, targetMinor: String(row!.targetMinor) });
    },
  );

  app.get<{ Params: { id: string } }>("/api/v1/admin/campaigns/:id", { preHandler: [requireAuth] }, async (request) => {
    const row = await loadCampaignOr404(db, request.params.id);
    assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "read", row);
    const collected = await campaignCollectedMinor(db, row.id);
    const trs = await db.select().from(campaignTranslations).where(eq(campaignTranslations.campaignId, row.id));
    const gallery = await db.select().from(campaignMedia).where(eq(campaignMedia.campaignId, row.id)).orderBy(asc(campaignMedia.sortOrder));
    return { ...row, targetMinor: String(row.targetMinor), collectedMinor: String(collected), progressPercent: progressPercent(collected, row.targetMinor), translations: trs, gallery };
  });

  app.patch<{ Params: { id: string }; Body: Record<string, unknown> }>(
    "/api/v1/admin/campaigns/:id",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object", additionalProperties: false,
          properties: {
            slug: { type: "string", maxLength: 80 },
            categoryId: { type: "string", format: "uuid" },
            seriesId: { type: ["string", "null"], format: "uuid" },
            featuredMediaId: { type: ["string", "null"], format: "uuid" },
            targetMinor: { type: "string", pattern: "^[0-9]+$" },
            currency: { type: "string", minLength: 3, maxLength: 3 },
            startsAt: { type: ["string", "null"], format: "date-time" },
            endsAt: { type: ["string", "null"], format: "date-time" },
            locationText: { type: ["string", "null"], maxLength: 200 },
            internalNotes: { type: ["string", "null"], maxLength: 5000 },
            sortOrder: { type: "integer" },
          },
        },
      },
    },
    async (request) => {
      const row = await loadCampaignOr404(db, request.params.id);
      assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "update", row);
      const b = request.body as Record<string, unknown>;
      const patch: Record<string, unknown> = {};
      if (b.slug !== undefined) patch.slug = assertSlug(b.slug);
      if (b.categoryId !== undefined) {
        const newCat = String(b.categoryId);
        // Moving into a new category needs create-scope there too.
        if (!canCreateInScope(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), { categoryId: newCat, seriesId: b.seriesId !== undefined ? (b.seriesId as string | null) : row.seriesId })) {
          throw new ApiError("FORBIDDEN", "Missing permission: campaigns:create in target scope");
        }
        patch.categoryId = newCat;
      }
      if (b.seriesId !== undefined) patch.seriesId = b.seriesId;
      if (b.featuredMediaId !== undefined) patch.featuredMediaId = b.featuredMediaId;
      if (b.targetMinor !== undefined) patch.targetMinor = BigInt(String(b.targetMinor));
      if (b.currency !== undefined) patch.currency = String(b.currency).toUpperCase();
      if (b.startsAt !== undefined) patch.startsAt = b.startsAt ? new Date(String(b.startsAt)) : null;
      if (b.endsAt !== undefined) patch.endsAt = b.endsAt ? new Date(String(b.endsAt)) : null;
      if (b.locationText !== undefined) patch.locationText = b.locationText;
      if (b.internalNotes !== undefined) patch.internalNotes = b.internalNotes;
      if (b.sortOrder !== undefined) patch.sortOrder = b.sortOrder;
      const startsAt = (patch.startsAt as Date | null | undefined) ?? row.startsAt;
      const endsAt = (patch.endsAt as Date | null | undefined) ?? row.endsAt;
      if (startsAt && endsAt && endsAt <= startsAt) throw new ApiError("VALIDATION", "endsAt must be after startsAt.");
      await db.update(campaigns).set(patch).where(eq(campaigns.id, row.id));
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaigns.update", resource: "campaigns", resourceId: row.id, campaignId: row.id, metadata: { fields: Object.keys(patch) }, ip: clientIp(request) });
      const [updated] = await db.select().from(campaigns).where(eq(campaigns.id, row.id)).limit(1);
      return { ...updated, targetMinor: String(updated!.targetMinor) };
    },
  );

  app.post<{ Params: { id: string } }>("/api/v1/admin/campaigns/:id/publish", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadCampaignOr404(db, request.params.id);
    assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "publish", row);
    if (row.status === "archived") throw new ApiError("CONFLICT", "Archived campaigns cannot be published.");
    await db.update(campaigns).set({ status: "active" }).where(eq(campaigns.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaigns.publish", resource: "campaigns", resourceId: row.id, campaignId: row.id, ip: clientIp(request) });
    return { ok: true, status: "active" };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/campaigns/:id/archive", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadCampaignOr404(db, request.params.id);
    assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "delete", row);
    await db.update(campaigns).set({ status: "archived" }).where(eq(campaigns.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaigns.archive", resource: "campaigns", resourceId: row.id, campaignId: row.id, ip: clientIp(request) });
    return { ok: true, status: "archived" };
  });

  app.put<{ Params: { id: string; locale: string }; Body: { title: string; summary?: string | null; descriptionHtml?: string | null } }>(
    "/api/v1/admin/campaigns/:id/translations/:locale",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const row = await loadCampaignOr404(db, request.params.id);
      assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "update", row);
      const locale = parseLocale(request.params.locale);
      const content = {
        title: request.body.title,
        summary: request.body.summary ?? null,
        descriptionHtml: sanitizeHtml(request.body.descriptionHtml),
      };
      // Source ('fa') edits refresh sourceHash so MT staleness is detectable.
      const hash = locale === "fa" ? sourceHashOf(content) : undefined;
      const values = {
        campaignId: row.id, locale, ...content,
        translationStatus: locale === "fa" ? "source" : "manual",
        isManualLocked: locale !== "fa",
        ...(hash ? { sourceHash: hash } : {}),
      };
      const [existing] = await db.select().from(campaignTranslations)
        .where(and(eq(campaignTranslations.campaignId, row.id), eq(campaignTranslations.locale, locale))).limit(1);
      if (existing) {
        await db.update(campaignTranslations).set(values)
          .where(and(eq(campaignTranslations.campaignId, row.id), eq(campaignTranslations.locale, locale)));
      } else {
        await db.insert(campaignTranslations).values(values);
      }
      // Changing the fa source marks machine translations stale (never locked ones).
      if (locale === "fa") {
        await db.update(campaignTranslations)
          .set({ translationStatus: "stale" })
          .where(and(eq(campaignTranslations.campaignId, row.id), eq(campaignTranslations.isManualLocked, false), sql`${campaignTranslations.locale} <> 'fa'`));
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaigns.translation_update", resource: "campaigns", resourceId: row.id, campaignId: row.id, metadata: { locale }, ip: clientIp(request) });
      return { ok: true, locale };
    },
  );

  app.post<{ Params: { id: string }; Body: { locales?: string[] } }>(
    "/api/v1/admin/campaigns/:id/auto-translate",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const row = await loadCampaignOr404(db, request.params.id);
      assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "update", row);
      // Dedicated grant (PERMISSIONS.md): translations:update in scope (or global/super).
      // Manual-lock protection itself lives in autoTranslateCampaign.
      const grants = request.authGrants ?? [];
      const canTranslate =
        Boolean(request.authUser?.isSuperAdmin) ||
        campaignScopeAllows(grants, false, "translations", "update", campaignRef(row));
      if (!canTranslate) {
        throw new ApiError("FORBIDDEN", "Missing permission: translations:update in this scope");
      }
      const requested = (request.body?.locales ?? ["ar", "en"]).filter((l): l is Locale => isLocale(l) && l !== "fa");
      const result = await autoTranslateCampaign(db, row.id, requested.length ? requested : (["ar", "en"] as Locale[]), deps.translator);
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "campaigns.auto_translate", resource: "campaigns", resourceId: row.id, campaignId: row.id, metadata: { providerConfigured: result.providerConfigured, translated: result.translated, skippedLocked: result.skippedLocked }, ip: clientIp(request) });
      return result;
    },
  );

  app.post<{ Params: { id: string }; Body: { mediaId: string; kind?: string; sortOrder?: number } }>(
    "/api/v1/admin/campaigns/:id/media",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      const row = await loadCampaignOr404(db, request.params.id);
      assertCampaignVisible(request.authUser!, request.authGrants ?? [], "campaigns", "update", row);
      const kind = request.body.kind === "featured" ? "featured" : "gallery";
      const [link] = await db.insert(campaignMedia).values({
        campaignId: row.id, mediaId: request.body.mediaId, kind, sortOrder: request.body.sortOrder ?? 0,
      }).returning().catch(() => { throw new ApiError("VALIDATION", "Media asset does not exist or is already linked."); });
      return reply.status(201).send(link);
    },
  );

  /* ------------------------------ Public API ---------------------------- */
  app.get("/api/v1/public/stats", async () => {
    const visible = await db.select().from(campaigns)
      .where(inArray(campaigns.status, [...PUBLIC_VISIBLE_STATUSES]));
    let collected = 0n;
    for (const c of visible) collected += await campaignCollectedMinor(db, c.id);
    const [rep] = await db.select({ n: sql<number>`count(*)::int` }).from(publicReports)
      .where(eq(publicReports.status, "published"));
    return {
      campaignsCount: visible.length,
      collectedMinor: String(collected),
      reportsCount: Number(rep?.n ?? 0),
    };
  });

  app.get("/api/v1/public/categories", async (request) => {
    const locale = parseLocale((request.query as { locale?: string }).locale);
    const cats = await db.select().from(campaignCategories)
      .where(eq(campaignCategories.isActive, true)).orderBy(asc(campaignCategories.sortOrder));
    const items = [];
    for (const c of cats) {
      const trs = await db.select().from(categoryTranslations).where(eq(categoryTranslations.categoryId, c.id));
      const byLocale = new Map(trs.map((x) => [x.locale, x]));
      const tr = byLocale.get(locale) ?? byLocale.get("fa");
      const previewRows = await db.select().from(campaigns)
        .where(and(eq(campaigns.categoryId, c.id), inArray(campaigns.status, [...PUBLIC_VISIBLE_STATUSES])))
        .orderBy(asc(campaigns.sortOrder), desc(campaigns.createdAt)).limit(4);
      const preview = [];
      for (const p of previewRows) preview.push(await publicCampaignSummary(db, p, locale));
      items.push({
        id: c.id, slug: c.slug, name: tr?.name ?? c.slug, description: tr?.description ?? null,
        locale: (tr?.locale ?? locale) as Locale, sortOrder: c.sortOrder, previewCampaigns: preview,
      });
    }
    return { items };
  });

  app.get("/api/v1/public/campaigns", async (request) => {
    const q = request.query as { locale?: string; category?: string; page?: string; limit?: string; q?: string };
    const locale = parseLocale(q.locale);
    const page = Math.max(1, Number(q.page ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, Number(q.limit ?? "20") || 20));
    let cond = inArray(campaigns.status, [...PUBLIC_VISIBLE_STATUSES]);
    if (q.category) {
      const [cat] = await db.select({ id: campaignCategories.id }).from(campaignCategories).where(eq(campaignCategories.slug, q.category)).limit(1);
      if (!cat) return { items: [], page, limit, total: 0 };
      cond = and(cond, eq(campaigns.categoryId, cat.id)) as typeof cond;
    }
    if (q.q) {
      const term = `%${q.q}%`;
      cond = and(cond, sql`exists (
        select 1 from campaign_translations ct
        where ct.campaign_id = ${campaigns.id}
          and (ct.title ilike ${term} or ct.summary ilike ${term})
      )`) as typeof cond;
    }
    const rows = await db.select().from(campaigns).where(cond)
      .orderBy(asc(campaigns.sortOrder), desc(campaigns.createdAt))
      .limit(limit).offset((page - 1) * limit);
    const [countRow] = await db.select({ n: sql<number>`count(*)::int` }).from(campaigns).where(cond);
    const items = [];
    for (const r of rows) items.push(await publicCampaignSummary(db, r, locale));
    return { items, page, limit, total: Number(countRow?.n ?? 0) };
  });

  app.get<{ Params: { slug: string } }>("/api/v1/public/campaigns/:slug", async (request) => {
    const q = request.query as { locale?: string };
    const locale = parseLocale(q.locale);
    const row = await loadCampaignOr404(db, request.params.slug, true);
    if (!(PUBLIC_VISIBLE_STATUSES as readonly string[]).includes(row.status)) {
      throw new ApiError("NOT_FOUND", "Campaign not found.");
    }
    const summary = await publicCampaignSummary(db, row, locale);
    const tr = await translatedTitle(db, row.id, locale);
    const galleryRows = await db.select({
      id: campaignMedia.id, kind: campaignMedia.kind, sortOrder: campaignMedia.sortOrder,
      mediaId: campaignMedia.mediaId, path: mediaAssets.relativePath,
    }).from(campaignMedia)
      .innerJoin(mediaAssets, eq(campaignMedia.mediaId, mediaAssets.id))
      .where(eq(campaignMedia.campaignId, row.id)).orderBy(asc(campaignMedia.sortOrder));

    let seriesStages: unknown[] = [];
    if (row.seriesId) {
      const stageRows = await db.select().from(campaigns)
        .where(and(eq(campaigns.seriesId, row.seriesId), inArray(campaigns.status, [...PUBLIC_VISIBLE_STATUSES])))
        .orderBy(asc(campaigns.startsAt), asc(campaigns.createdAt));
      seriesStages = [];
      for (const s of stageRows) {
        const sSummary = await publicCampaignSummary(db, s, locale);
        const [repCount] = await db.select({ n: sql<number>`count(*)::int` }).from(publicReports)
          .where(and(eq(publicReports.campaignId, s.id), eq(publicReports.status, "published")));
        seriesStages.push({ ...sSummary, publishedReportsCount: Number(repCount?.n ?? 0), isCurrent: s.id === row.id });
      }
    }

    // Related: same category, excluding self.
    const relatedRows = await db.select().from(campaigns)
      .where(and(eq(campaigns.categoryId, row.categoryId), inArray(campaigns.status, [...PUBLIC_VISIBLE_STATUSES]), sql`${campaigns.id} <> ${row.id}`))
      .orderBy(asc(campaigns.sortOrder)).limit(4);
    const related = [];
    for (const r of relatedRows) related.push(await publicCampaignSummary(db, r, locale));

    return {
      ...summary,
      descriptionHtml: tr?.descriptionHtml ?? null,
      gallery: galleryRows,
      seriesStages,
      relatedCampaigns: related,
    };
  });
}

