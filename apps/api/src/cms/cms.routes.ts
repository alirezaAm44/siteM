import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { isLocale, type Locale } from "@miandar/shared";
import { writeAudit } from "../lib/audit.js";
import { ApiError } from "../lib/errors.js";
import { sanitizeHtml } from "../lib/sanitize.js";
import { sha256Hex } from "../lib/tokens.js";
import {
  contactMessages,
  newsArticles,
  newsTranslations,
  pageTranslations,
  pages,
  publicReports,
  reportTranslations,
  settings,
  sliderItems,
} from "../db/schema/cms.js";
import { campaigns } from "../db/schema/campaigns.js";
import { auditLogs } from "../db/schema/audit.js";
import {
  clientIp,
  requireAuth,
  requireCsrf,
  requireSuperOrPermitted,
  type AuthDeps,
} from "../identity/guards.js";
import {
  campaignScopeAllows,
  campaignScopeCondition,
} from "../permissions/engine.js";
import { SimpleRateLimiter } from "../finance/finance.service.js";

/**
 * CMS routes (Phase 5): news, pages, slider, public reports (approval
 * workflow), settings, contact messages, audit viewer, and the public
 * CMS read APIs. Content lifecycle: draft → scheduled/published →
 * archived/trashed (restore). Reports: draft → pending_approval →
 * published (maker≠checker on approval).
 */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function assertSlug(slug: unknown): string {
  if (typeof slug !== "string" || !SLUG_RE.test(slug) || slug.length > 80) {
    throw new ApiError("VALIDATION", "Slug must be lowercase letters/digits with single hyphens (max 80 chars).");
  }
  return slug;
}

function parseLocale(value: unknown, fallback: Locale = "fa"): Locale {
  return typeof value === "string" && isLocale(value) ? value : fallback;
}

function pagination(q: { page?: string; limit?: string }) {
  const page = Math.max(1, Number(q.page ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(q.limit ?? "20") || 20));
  return { page, limit, offset: (page - 1) * limit };
}

type TranslationInput = { title: string; summary?: string | null; bodyHtml?: string | null };

function sourceHash(title: string, summary: string | null, body: string | null): string {
  return sha256Hex(JSON.stringify([title, summary ?? "", body ?? ""]));
}

async function assertReportCampaignAccess(
  request: { authUser?: { isSuperAdmin: boolean }; authGrants?: import("../permissions/engine.js").Grant[] },
  db: AuthDeps["db"],
  campaignId: string | null,
  action: string,
): Promise<void> {
  if (!campaignId) {
    // Unlinked (organisation-wide) reports need the global grant.
    const ok = request.authUser?.isSuperAdmin ||
      (request.authGrants ?? []).some(
        (g) => g.resource === "public_reports" && g.action === action && g.scopeType === "global",
      );
    if (!ok) throw new ApiError("FORBIDDEN", `Missing permission: public_reports:${action}`);
    return;
  }
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
  if (!campaign) throw new ApiError("VALIDATION", "campaignId does not exist.");
  const ref = { campaignId: campaign.id, seriesId: campaign.seriesId, categoryId: campaign.categoryId };
  if (campaignScopeAllows(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), "public_reports", action as never, ref)) return;
  const readable =
    campaignScopeAllows(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), "public_reports", "read" as never, ref) ||
    campaignScopeAllows(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), "campaigns", "read", ref);
  if (readable) throw new ApiError("FORBIDDEN", `Missing permission: public_reports:${action}`);
  throw new ApiError("NOT_FOUND", "Report not found.");
}

export function registerCmsRoutes(app: FastifyInstance, deps: AuthDeps): void {
  const db = deps.db;
  const contactLimiter = new SimpleRateLimiter(10, 60 * 60 * 1000);

  /* --------------------------------- News --------------------------------- */
  app.get("/api/v1/admin/news", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "news", "read");
    const q = request.query as { status?: string; page?: string; limit?: string };
    const { page, limit, offset } = pagination(q);
    const rows = q.status
      ? await db.select().from(newsArticles).where(eq(newsArticles.status, q.status)).orderBy(desc(newsArticles.createdAt)).limit(limit).offset(offset)
      : await db.select().from(newsArticles).orderBy(desc(newsArticles.createdAt)).limit(limit).offset(offset);
    const items = [];
    for (const r of rows) {
      const trs = await db.select().from(newsTranslations).where(eq(newsTranslations.articleId, r.id));
      items.push({ ...r, translations: trs });
    }
    return { items, page, limit };
  });

  app.post<{ Body: { slug: string; featuredMediaId?: string | null; translation?: TranslationInput } }>(
    "/api/v1/admin/news",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      requireSuperOrPermitted(request, "news", "create");
      const slug = assertSlug(request.body.slug);
      const [dup] = await db.select({ id: newsArticles.id }).from(newsArticles).where(eq(newsArticles.slug, slug)).limit(1);
      if (dup) throw new ApiError("CONFLICT", "News slug already exists.");
      const [row] = await db.insert(newsArticles).values({
        slug, featuredMediaId: request.body.featuredMediaId ?? null,
        status: "draft", createdById: request.authUser!.id, updatedById: request.authUser!.id,
      }).returning();
      if (request.body.translation) {
        const body = sanitizeHtml(request.body.translation.bodyHtml);
        await db.insert(newsTranslations).values({
          articleId: row!.id, locale: "fa",
          title: request.body.translation.title,
          summary: request.body.translation.summary ?? null,
          bodyHtml: body,
          translationStatus: "source", isManualLocked: false,
          sourceHash: sourceHash(request.body.translation.title, request.body.translation.summary ?? null, body),
        });
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "news.create", resource: "news", resourceId: row!.id, ip: clientIp(request) });
      return reply.status(201).send(row);
    },
  );

  app.get<{ Params: { id: string } }>("/api/v1/admin/news/:id", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "news", "read");
    const [row] = await db.select().from(newsArticles).where(eq(newsArticles.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "News article not found.");
    const trs = await db.select().from(newsTranslations).where(eq(newsTranslations.articleId, row.id));
    return { ...row, translations: trs };
  });

  app.patch<{ Params: { id: string }; Body: { slug?: string; featuredMediaId?: string | null } }>(
    "/api/v1/admin/news/:id",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      requireSuperOrPermitted(request, "news", "update");
      const [row] = await db.select().from(newsArticles).where(eq(newsArticles.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "News article not found.");
      const patch: Partial<typeof newsArticles.$inferSelect> = { updatedById: request.authUser!.id };
      if (request.body.slug !== undefined) patch.slug = assertSlug(request.body.slug);
      if (request.body.featuredMediaId !== undefined) patch.featuredMediaId = request.body.featuredMediaId;
      await db.update(newsArticles).set(patch).where(eq(newsArticles.id, row.id));
      return { ok: true };
    },
  );

  app.put<{ Params: { id: string; locale: string }; Body: TranslationInput }>(
    "/api/v1/admin/news/:id/translations/:locale",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      requireSuperOrPermitted(request, "news", "update");
      const locale = parseLocale(request.params.locale);
      const [row] = await db.select().from(newsArticles).where(eq(newsArticles.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "News article not found.");
      const body = sanitizeHtml(request.body.bodyHtml);
      const values = {
        articleId: row.id, locale, title: request.body.title,
        summary: request.body.summary ?? null, bodyHtml: body,
        translationStatus: locale === "fa" ? "source" : "manual",
        isManualLocked: locale !== "fa",
        ...(locale === "fa" ? { sourceHash: sourceHash(request.body.title, request.body.summary ?? null, body) } : {}),
      };
      const [existing] = await db.select().from(newsTranslations)
        .where(and(eq(newsTranslations.articleId, row.id), eq(newsTranslations.locale, locale))).limit(1);
      if (existing) {
        await db.update(newsTranslations).set(values).where(and(eq(newsTranslations.articleId, row.id), eq(newsTranslations.locale, locale)));
      } else {
        await db.insert(newsTranslations).values(values);
      }
      if (locale === "fa") {
        await db.update(newsTranslations).set({ translationStatus: "stale" })
          .where(and(eq(newsTranslations.articleId, row.id), eq(newsTranslations.isManualLocked, false), sql`${newsTranslations.locale} <> 'fa'`));
      }
      await db.update(newsArticles).set({ updatedById: request.authUser!.id }).where(eq(newsArticles.id, row.id));
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "news.translation_update", resource: "news", resourceId: row.id, metadata: { locale }, ip: clientIp(request) });
      return { ok: true, locale };
    },
  );

  app.post<{ Params: { id: string }; Body?: { publishedAt?: string } }>("/api/v1/admin/news/:id/publish", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "news", "publish");
    const [row] = await db.select().from(newsArticles).where(eq(newsArticles.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "News article not found.");
    const [fa] = await db.select().from(newsTranslations)
      .where(and(eq(newsTranslations.articleId, row.id), eq(newsTranslations.locale, "fa"))).limit(1);
    if (!fa?.title) throw new ApiError("VALIDATION", "A Persian (source) title is required before publishing.");
    const when = request.body?.publishedAt ? new Date(request.body.publishedAt) : new Date();
    const isFuture = when.getTime() > Date.now();
    await db.update(newsArticles).set({
      status: isFuture ? "scheduled" : "published", publishedAt: when, updatedById: request.authUser!.id,
    }).where(eq(newsArticles.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: isFuture ? "news.schedule" : "news.publish", resource: "news", resourceId: row.id, ip: clientIp(request) });
    return { ok: true, status: isFuture ? "scheduled" : "published", publishedAt: when };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/news/:id/trash", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "news", "delete");
    const [row] = await db.select().from(newsArticles).where(eq(newsArticles.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "News article not found.");
    await db.update(newsArticles).set({ status: "trashed", trashedAt: new Date() }).where(eq(newsArticles.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "news.trash", resource: "news", resourceId: row.id, ip: clientIp(request) });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/news/:id/restore", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "news", "update");
    const [row] = await db.select().from(newsArticles).where(eq(newsArticles.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "News article not found.");
    await db.update(newsArticles).set({ status: "draft", trashedAt: null }).where(eq(newsArticles.id, row.id));
    return { ok: true, status: "draft" };
  });

  /* --------------------------------- Pages -------------------------------- */
  app.get("/api/v1/admin/pages", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "pages", "read");
    const rows = await db.select().from(pages).orderBy(asc(pages.slug));
    const items = [];
    for (const r of rows) {
      const trs = await db.select().from(pageTranslations).where(eq(pageTranslations.pageId, r.id));
      items.push({ ...r, translations: trs });
    }
    return { items };
  });

  app.post<{ Body: { slug: string; kind?: string; translation?: TranslationInput } }>(
    "/api/v1/admin/pages",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      requireSuperOrPermitted(request, "pages", "create");
      const slug = assertSlug(request.body.slug);
      const [dup] = await db.select({ id: pages.id }).from(pages).where(eq(pages.slug, slug)).limit(1);
      if (dup) throw new ApiError("CONFLICT", "Page slug already exists.");
      const [row] = await db.insert(pages).values({
        slug, kind: request.body.kind ?? "general", status: "draft",
        createdById: request.authUser!.id, updatedById: request.authUser!.id,
      }).returning();
      if (request.body.translation) {
        await db.insert(pageTranslations).values({
          pageId: row!.id, locale: "fa", title: request.body.translation.title,
          bodyHtml: sanitizeHtml(request.body.translation.bodyHtml),
          translationStatus: "source", isManualLocked: false,
        });
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "pages.create", resource: "pages", resourceId: row!.id, ip: clientIp(request) });
      return reply.status(201).send(row);
    },
  );

  app.put<{ Params: { id: string; locale: string }; Body: TranslationInput }>(
    "/api/v1/admin/pages/:id/translations/:locale",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      requireSuperOrPermitted(request, "pages", "update");
      const locale = parseLocale(request.params.locale);
      const [row] = await db.select().from(pages).where(eq(pages.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "Page not found.");
      const values = {
        pageId: row.id, locale, title: request.body.title,
        bodyHtml: sanitizeHtml(request.body.bodyHtml),
        translationStatus: locale === "fa" ? "source" : "manual",
        isManualLocked: locale !== "fa",
      };
      const [existing] = await db.select().from(pageTranslations)
        .where(and(eq(pageTranslations.pageId, row.id), eq(pageTranslations.locale, locale))).limit(1);
      if (existing) await db.update(pageTranslations).set(values).where(and(eq(pageTranslations.pageId, row.id), eq(pageTranslations.locale, locale)));
      else await db.insert(pageTranslations).values(values);
      await db.update(pages).set({ updatedById: request.authUser!.id }).where(eq(pages.id, row.id));
      return { ok: true };
    },
  );

  app.post<{ Params: { id: string }; Body?: { publishedAt?: string } }>("/api/v1/admin/pages/:id/publish", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "pages", "publish");
    const [row] = await db.select().from(pages).where(eq(pages.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "Page not found.");
    const when = request.body?.publishedAt ? new Date(request.body.publishedAt) : new Date();
    const future = when.getTime() > Date.now();
    await db.update(pages).set({ status: future ? "scheduled" : "published", publishedAt: when, updatedById: request.authUser!.id }).where(eq(pages.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: future ? "pages.schedule" : "pages.publish", resource: "pages", resourceId: row.id, ip: clientIp(request) });
    return { ok: true, status: future ? "scheduled" : "published" };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/pages/:id/trash", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "pages", "delete");
    const [row] = await db.select().from(pages).where(eq(pages.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "Page not found.");
    await db.update(pages).set({ status: "trashed", trashedAt: new Date() }).where(eq(pages.id, row.id));
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/pages/:id/restore", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "pages", "update");
    const [row] = await db.select().from(pages).where(eq(pages.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "Page not found.");
    await db.update(pages).set({ status: "draft", trashedAt: null }).where(eq(pages.id, row.id));
    return { ok: true, status: "draft" };
  });

  /* -------------------------------- Slider -------------------------------- */
  app.get("/api/v1/admin/slider-items", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "news", "read");
    const rows = await db.select().from(sliderItems).orderBy(asc(sliderItems.sortOrder));
    return { items: rows };
  });

  app.post<{ Body: { newsArticleId: string; summaryOverride?: string | null; sortOrder?: number; isEnabled?: boolean; startsAt?: string | null; endsAt?: string | null } }>(
    "/api/v1/admin/slider-items",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      requireSuperOrPermitted(request, "news", "update");
      const [article] = await db.select({ id: newsArticles.id }).from(newsArticles).where(eq(newsArticles.id, request.body.newsArticleId)).limit(1);
      if (!article) throw new ApiError("VALIDATION", "newsArticleId does not exist.");
      const startsAt = request.body.startsAt ? new Date(request.body.startsAt) : null;
      const endsAt = request.body.endsAt ? new Date(request.body.endsAt) : null;
      if (startsAt && endsAt && endsAt <= startsAt) throw new ApiError("VALIDATION", "endsAt must be after startsAt.");
      const [row] = await db.insert(sliderItems).values({
        newsArticleId: request.body.newsArticleId,
        summaryOverride: request.body.summaryOverride ?? null,
        sortOrder: request.body.sortOrder ?? 0,
        isEnabled: request.body.isEnabled ?? true,
        startsAt, endsAt,
      }).returning().catch(() => { throw new ApiError("CONFLICT", "This article is already in the slider."); });
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "slider.create", resource: "slider_items", resourceId: row!.id, ip: clientIp(request) });
      return reply.status(201).send(row);
    },
  );

  app.patch<{ Params: { id: string }; Body: { summaryOverride?: string | null; sortOrder?: number; isEnabled?: boolean; startsAt?: string | null; endsAt?: string | null } }>(
    "/api/v1/admin/slider-items/:id",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      requireSuperOrPermitted(request, "news", "update");
      const [row] = await db.select().from(sliderItems).where(eq(sliderItems.id, request.params.id)).limit(1);
      if (!row) throw new ApiError("NOT_FOUND", "Slider item not found.");
      const b = request.body;
      const patch: Partial<typeof sliderItems.$inferSelect> = {};
      if (b.summaryOverride !== undefined) patch.summaryOverride = b.summaryOverride;
      if (b.sortOrder !== undefined) patch.sortOrder = b.sortOrder;
      if (b.isEnabled !== undefined) patch.isEnabled = b.isEnabled;
      if (b.startsAt !== undefined) patch.startsAt = b.startsAt ? new Date(b.startsAt) : null;
      if (b.endsAt !== undefined) patch.endsAt = b.endsAt ? new Date(b.endsAt) : null;
      await db.update(sliderItems).set(patch).where(eq(sliderItems.id, row.id));
      return { ok: true };
    },
  );

  app.delete<{ Params: { id: string } }>("/api/v1/admin/slider-items/:id", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "news", "update");
    const [row] = await db.select().from(sliderItems).where(eq(sliderItems.id, request.params.id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "Slider item not found.");
    await db.delete(sliderItems).where(eq(sliderItems.id, row.id));
    return { ok: true };
  });

  /* ----------------------------- Public reports ----------------------------- */
  app.get("/api/v1/admin/public-reports", { preHandler: [requireAuth] }, async (request) => {
    const rows = await db.select().from(publicReports).orderBy(desc(publicReports.createdAt)).limit(200);
    const items = [];
    for (const r of rows) {
      try {
        await assertReportCampaignAccess(request, db, r.campaignId, "read");
      } catch {
        continue; // scoped-out rows are simply invisible in lists
      }
      const trs = await db.select().from(reportTranslations).where(eq(reportTranslations.reportId, r.id));
      items.push({ ...r, translations: trs });
    }
    return { items };
  });

  app.post<{ Body: { campaignId?: string | null; cardMediaId?: string | null; translation?: TranslationInput } }>(
    "/api/v1/admin/public-reports",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      await assertReportCampaignAccess(request, db, request.body.campaignId ?? null, "create");
      const [row] = await db.insert(publicReports).values({
        campaignId: request.body.campaignId ?? null,
        cardMediaId: request.body.cardMediaId ?? null,
        status: "draft",
        preparedById: request.authUser!.id,
      }).returning();
      if (request.body.translation) {
        await db.insert(reportTranslations).values({
          reportId: row!.id, locale: "fa",
          title: request.body.translation.title,
          summary: request.body.translation.summary ?? null,
          bodyHtml: sanitizeHtml(request.body.translation.bodyHtml),
          translationStatus: "source", isManualLocked: false,
        });
      }
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "public_reports.create", resource: "public_reports", resourceId: row!.id, campaignId: row!.campaignId, ip: clientIp(request) });
      return reply.status(201).send(row);
    },
  );

  async function loadReport(id: string) {
    const [row] = await db.select().from(publicReports).where(eq(publicReports.id, id)).limit(1);
    if (!row) throw new ApiError("NOT_FOUND", "Report not found.");
    return row;
  }

  app.put<{ Params: { id: string; locale: string }; Body: TranslationInput }>(
    "/api/v1/admin/public-reports/:id/translations/:locale",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const row = await loadReport(request.params.id);
      await assertReportCampaignAccess(request, db, row.campaignId, "update");
      const locale = parseLocale(request.params.locale);
      const values = {
        reportId: row.id, locale, title: request.body.title,
        summary: request.body.summary ?? null,
        bodyHtml: sanitizeHtml(request.body.bodyHtml),
        translationStatus: locale === "fa" ? "source" : "manual",
        isManualLocked: locale !== "fa",
      };
      const [existing] = await db.select().from(reportTranslations)
        .where(and(eq(reportTranslations.reportId, row.id), eq(reportTranslations.locale, locale))).limit(1);
      if (existing) await db.update(reportTranslations).set(values).where(and(eq(reportTranslations.reportId, row.id), eq(reportTranslations.locale, locale)));
      else await db.insert(reportTranslations).values(values);
      return { ok: true };
    },
  );

  app.post<{ Params: { id: string } }>("/api/v1/admin/public-reports/:id/submit", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadReport(request.params.id);
    await assertReportCampaignAccess(request, db, row.campaignId, "update");
    if (row.status !== "draft" && row.status !== "rejected") throw new ApiError("CONFLICT", `Report in status ${row.status} cannot be submitted.`);
    await db.update(publicReports).set({ status: "pending_approval" }).where(eq(publicReports.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "public_reports.submit", resource: "public_reports", resourceId: row.id, campaignId: row.campaignId, ip: clientIp(request) });
    return { ok: true, status: "pending_approval" };
  });

  app.post<{ Params: { id: string }; Body?: { note?: string } }>("/api/v1/admin/public-reports/:id/approve", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadReport(request.params.id);
    await assertReportCampaignAccess(request, db, row.campaignId, "approve");
    if (row.preparedById === request.authUser!.id) {
      throw new ApiError("FORBIDDEN", "Maker-checker: the preparer cannot approve their own report.");
    }
    if (row.status !== "pending_approval") throw new ApiError("CONFLICT", `Report in status ${row.status} cannot be approved.`);
    await db.update(publicReports).set({
      status: "pending_approval", approvedById: request.authUser!.id, approvedAt: new Date(),
      approvalNote: request.body?.note ?? row.approvalNote,
    }).where(eq(publicReports.id, row.id));
    // Approval is recorded; publication is the separate publish step below.
    // To keep the DB invariant (published ⇒ approvedBy+publishedAt), approve
    // moves to a distinct internal marker via approvalNote; status stays
    // pending_approval until publish. Audit distinguishes the acts.
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "public_reports.approve", resource: "public_reports", resourceId: row.id, campaignId: row.campaignId, ip: clientIp(request) });
    return { ok: true, approved: true };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/public-reports/:id/publish", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadReport(request.params.id);
    await assertReportCampaignAccess(request, db, row.campaignId, "publish");
    if (!row.approvedById) throw new ApiError("CONFLICT", "Report must be approved before publishing.");
    if (row.status !== "pending_approval") throw new ApiError("CONFLICT", `Report in status ${row.status} cannot be published.`);
    await db.update(publicReports).set({ status: "published", publishedAt: new Date() }).where(eq(publicReports.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "public_reports.publish", resource: "public_reports", resourceId: row.id, campaignId: row.campaignId, ip: clientIp(request) });
    return { ok: true, status: "published" };
  });

  app.post<{ Params: { id: string }; Body?: { note?: string } }>("/api/v1/admin/public-reports/:id/reject", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadReport(request.params.id);
    await assertReportCampaignAccess(request, db, row.campaignId, "approve");
    if (row.status !== "pending_approval") throw new ApiError("CONFLICT", `Report in status ${row.status} cannot be rejected.`);
    await db.update(publicReports).set({ status: "rejected", approvalNote: request.body?.note ?? null, approvedById: null, approvedAt: null }).where(eq(publicReports.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "public_reports.reject", resource: "public_reports", resourceId: row.id, campaignId: row.campaignId, ip: clientIp(request) });
    return { ok: true, status: "rejected" };
  });

  app.post<{ Params: { id: string } }>("/api/v1/admin/public-reports/:id/unpublish", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const row = await loadReport(request.params.id);
    await assertReportCampaignAccess(request, db, row.campaignId, "publish");
    if (row.status !== "published") throw new ApiError("CONFLICT", "Only published reports can be unpublished.");
    await db.update(publicReports).set({ status: "draft", publishedAt: null }).where(eq(publicReports.id, row.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "public_reports.unpublish", resource: "public_reports", resourceId: row.id, campaignId: row.campaignId, ip: clientIp(request) });
    return { ok: true, status: "draft" };
  });

  /* ------------------------------- Settings ------------------------------- */
  const PUBLIC_SETTING_KEYS = ["siteName", "tagline", "contactEmail", "contactPhone", "address", "socialLinks", "heroSlogan"];

  app.get("/api/v1/admin/settings", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "settings", "read");
    const rows = await db.select().from(settings);
    const values: Record<string, unknown> = {};
    for (const r of rows) values[r.key] = r.valueJson;
    return { values };
  });

  app.put<{ Body: { values: Record<string, unknown> } }>("/api/v1/admin/settings", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "settings", "update");
    const keys = Object.keys(request.body.values ?? {});
    if (keys.length === 0) throw new ApiError("VALIDATION", "values must not be empty.");
    for (const [key, value] of Object.entries(request.body.values)) {
      const [existing] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
      if (existing) {
        await db.update(settings).set({ valueJson: value, updatedById: request.authUser!.id }).where(eq(settings.key, key));
      } else {
        await db.insert(settings).values({ key, valueJson: value, updatedById: request.authUser!.id });
      }
    }
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "settings.update", resource: "settings", metadata: { keys }, ip: clientIp(request) });
    return { ok: true, keys };
  });

  app.get("/api/v1/public/settings", async () => {
    const rows = await db.select().from(settings);
    const values: Record<string, unknown> = {};
    for (const r of rows) {
      if (PUBLIC_SETTING_KEYS.includes(r.key)) values[r.key] = r.valueJson;
    }
    return { values };
  });

  /* --------------------------- Contact messages --------------------------- */
  app.post<{ Body: { name: string; contact: string; subject?: string | null; message: string } }>(
    "/api/v1/public/contact-messages",
    {
      preHandler: [requireCsrf],
      schema: {
        body: {
          type: "object", required: ["name", "contact", "message"], additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 120 },
            contact: { type: "string", minLength: 3, maxLength: 254 },
            subject: { type: ["string", "null"], maxLength: 200 },
            message: { type: "string", minLength: 1, maxLength: 5000 },
          },
        },
      },
    },
    async (request, reply) => {
      if (!contactLimiter.allow(clientIp(request))) {
        throw new ApiError("RATE_LIMITED", "Too many messages. Please try later.");
      }
      const [row] = await db.insert(contactMessages).values({
        name: request.body.name, contact: request.body.contact,
        subject: request.body.subject ?? null, message: request.body.message,
      }).returning();
      return reply.status(201).send({ id: row!.id, ok: true });
    },
  );

  app.get("/api/v1/admin/contact-messages", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "pages", "read");
    const rows = await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(100);
    return { items: rows };
  });

  /* ------------------------------ Audit viewer ------------------------------ */
  app.get("/api/v1/admin/audit-logs", { preHandler: [requireAuth] }, async (request) => {
    const user = request.authUser!;
    const grants = request.authGrants ?? [];
    const hasGlobalAudit = user.isSuperAdmin ||
      grants.some((g) => g.resource === "audit_logs" && g.action === "read" && g.scopeType === "global");
    const q = request.query as { page?: string; limit?: string; action?: string; resource?: string };
    const { page, limit, offset } = pagination(q);
    let whereClause = undefined;
    if (!hasGlobalAudit) {
      const scoped = campaignScopeCondition(grants, false, "campaigns", "read", {
        campaignIdCol: auditLogs.campaignId,
      });
      if (!scoped) return { items: [], page, limit, total: 0 };
      whereClause = scoped;
    }
    const parts = [];
    if (whereClause) parts.push(whereClause);
    if (q.action) parts.push(eq(auditLogs.action, q.action));
    if (q.resource) parts.push(eq(auditLogs.resource, q.resource));
    const where = parts.length ? and(...parts) : undefined;
    const rows = await db.select().from(auditLogs).where(where).orderBy(desc(auditLogs.createdAt)).limit(limit).offset(offset);
    return { items: rows, page, limit };
  });

  /* ------------------------------ Public CMS ------------------------------ */
  app.get("/api/v1/public/slider", async (request) => {
    const q = request.query as { locale?: string };
    const locale = parseLocale(q.locale);
    const now = new Date();
    const items = await db.select({ s: sliderItems, n: newsArticles }).from(sliderItems)
      .innerJoin(newsArticles, eq(sliderItems.newsArticleId, newsArticles.id))
      .where(eq(sliderItems.isEnabled, true))
      .orderBy(asc(sliderItems.sortOrder));
    const out = [];
    for (const { s, n } of items) {
      if (n.status !== "published") continue;
      if (s.startsAt && s.startsAt > now) continue;
      if (s.endsAt && s.endsAt <= now) continue;
      const trs = await db.select().from(newsTranslations).where(eq(newsTranslations.articleId, n.id));
      const byLocale = new Map(trs.map((x) => [x.locale, x]));
      const tr = byLocale.get(locale) ?? byLocale.get("fa");
      out.push({
        id: s.id, newsSlug: n.slug,
        title: tr?.title ?? n.slug,
        summary: s.summaryOverride ?? tr?.summary ?? null,
        featuredMediaId: n.featuredMediaId,
        publishedAt: n.publishedAt,
      });
    }
    return { items: out };
  });

  app.get("/api/v1/public/news", async (request) => {
    const q = request.query as { locale?: string; page?: string; limit?: string };
    const locale = parseLocale(q.locale);
    const { page, limit, offset } = pagination(q);
    const rows = await db.select().from(newsArticles)
      .where(eq(newsArticles.status, "published")).orderBy(desc(newsArticles.publishedAt)).limit(limit).offset(offset);
    const items = [];
    for (const r of rows) {
      const trs = await db.select().from(newsTranslations).where(eq(newsTranslations.articleId, r.id));
      const byLocale = new Map(trs.map((x) => [x.locale, x]));
      const tr = byLocale.get(locale) ?? byLocale.get("fa");
      items.push({ id: r.id, slug: r.slug, title: tr?.title ?? r.slug, summary: tr?.summary ?? null, featuredMediaId: r.featuredMediaId, publishedAt: r.publishedAt, locale: (tr?.locale ?? locale) as Locale });
    }
    return { items, page, limit };
  });

  app.get<{ Params: { slug: string } }>("/api/v1/public/news/:slug", async (request) => {
    const q = request.query as { locale?: string };
    const locale = parseLocale(q.locale);
    const [row] = await db.select().from(newsArticles).where(eq(newsArticles.slug, request.params.slug)).limit(1);
    if (!row || row.status !== "published") throw new ApiError("NOT_FOUND", "News article not found.");
    const trs = await db.select().from(newsTranslations).where(eq(newsTranslations.articleId, row.id));
    const byLocale = new Map(trs.map((x) => [x.locale, x]));
    const tr = byLocale.get(locale) ?? byLocale.get("fa");
    return {
      id: row.id, slug: row.slug, title: tr?.title ?? row.slug,
      summary: tr?.summary ?? null, bodyHtml: tr?.bodyHtml ?? null,
      featuredMediaId: row.featuredMediaId, publishedAt: row.publishedAt,
      locale: (tr?.locale ?? locale) as Locale,
    };
  });

  app.get("/api/v1/public/reports", async (request) => {
    const q = request.query as { locale?: string; campaignId?: string };
    const locale = parseLocale(q.locale);
    const rows = q.campaignId
      ? await db.select().from(publicReports).where(and(eq(publicReports.status, "published"), eq(publicReports.campaignId, q.campaignId))).orderBy(desc(publicReports.publishedAt)).limit(50)
      : await db.select().from(publicReports).where(eq(publicReports.status, "published")).orderBy(desc(publicReports.publishedAt)).limit(50);
    const items = [];
    for (const r of rows) {
      const trs = await db.select().from(reportTranslations).where(eq(reportTranslations.reportId, r.id));
      const byLocale = new Map(trs.map((x) => [x.locale, x]));
      const tr = byLocale.get(locale) ?? byLocale.get("fa");
      items.push({ id: r.id, campaignId: r.campaignId, cardMediaId: r.cardMediaId, title: tr?.title ?? r.id, summary: tr?.summary ?? null, publishedAt: r.publishedAt, locale: (tr?.locale ?? locale) as Locale });
    }
    return { items };
  });

  app.get<{ Params: { id: string } }>("/api/v1/public/reports/:id", async (request) => {
    const q = request.query as { locale?: string };
    const locale = parseLocale(q.locale);
    const [row] = await db.select().from(publicReports).where(eq(publicReports.id, request.params.id)).limit(1);
    if (!row || row.status !== "published") throw new ApiError("NOT_FOUND", "Report not found.");
    const trs = await db.select().from(reportTranslations).where(eq(reportTranslations.reportId, row.id));
    const byLocale = new Map(trs.map((x) => [x.locale, x]));
    const tr = byLocale.get(locale) ?? byLocale.get("fa");
    let campaignSlug: string | null = null;
    if (row.campaignId) {
      const [c] = await db.select({ slug: campaigns.slug }).from(campaigns).where(eq(campaigns.id, row.campaignId)).limit(1);
      campaignSlug = c?.slug ?? null;
    }
    return {
      id: row.id, campaignId: row.campaignId, campaignSlug, cardMediaId: row.cardMediaId,
      title: tr?.title ?? row.id, summary: tr?.summary ?? null, bodyHtml: tr?.bodyHtml ?? null,
      publishedAt: row.publishedAt, locale: (tr?.locale ?? locale) as Locale,
    };
  });

  app.get<{ Params: { slug: string } }>("/api/v1/public/pages/:slug", async (request) => {
    const q = request.query as { locale?: string };
    const locale = parseLocale(q.locale);
    const [row] = await db.select().from(pages).where(eq(pages.slug, request.params.slug)).limit(1);
    if (!row || row.status !== "published") throw new ApiError("NOT_FOUND", "Page not found.");
    const trs = await db.select().from(pageTranslations).where(eq(pageTranslations.pageId, row.id));
    const byLocale = new Map(trs.map((x) => [x.locale, x]));
    const tr = byLocale.get(locale) ?? byLocale.get("fa");
    return {
      id: row.id, slug: row.slug, kind: row.kind,
      title: tr?.title ?? row.slug, bodyHtml: tr?.bodyHtml ?? null,
      locale: (tr?.locale ?? locale) as Locale, publishedAt: row.publishedAt,
    };
  });

}
