import { readFile } from "node:fs/promises";
import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { ApiError } from "../lib/errors.js";
import { writeAudit } from "../lib/audit.js";
import { campaigns, campaignCategories, campaignMedia } from "../db/schema/campaigns.js";
import { campaignDocuments } from "../db/schema/finance.js";
import { newsArticles, publicReports } from "../db/schema/cms.js";
import { mediaAssets, mediaVariants } from "../db/schema/media.js";
import {
  clientIp,
  requireAuth,
  requireCsrf,
  requireSuperOrPermitted,
  type AuthDeps,
} from "../identity/guards.js";
import type { MediaRoots } from "./media.service.js";
import {
  deleteMedia,
  resolveStoredPath,
  storeMedia,
} from "./media.service.js";

/**
 * Media library routes (Phase 5).
 * Admin: upload/list/get/delete with global media permissions.
 * Public: unauthenticated streaming of PUBLIC assets only
 * (/api/v1/public/media/:id[/:variant]) with immutable cache headers.
 * Private assets are never reachable here — finance downloads go through
 * the scoped document endpoints (Phase 4).
 */

export interface MediaRouteDeps extends AuthDeps {
  mediaRoots: MediaRoots;
}

export function registerMediaRoutes(app: FastifyInstance, deps: MediaRouteDeps): void {
  const db = deps.db;

  app.post("/api/v1/admin/media", { preHandler: [requireAuth, requireCsrf] }, async (request, reply) => {
    requireSuperOrPermitted(request, "media", "create");
    const file = await (request as unknown as {
      file: () => Promise<import("@fastify/multipart").MultipartFile>;
    }).file();
    if (!file) throw new ApiError("VALIDATION", "Multipart file field is required.");
    const buffer = await file.toBuffer();
    const fields = file.fields as Record<string, { value?: string } | Array<{ value?: string }>>;
    const fieldVal = (name: string): string | undefined => {
      const f = fields?.[name];
      if (Array.isArray(f)) return f[0]?.value;
      return f?.value;
    };
    const storageClass = fieldVal("storageClass") === "private" ? "private" : "public";
    const asset = await storeMedia(db, deps.mediaRoots, buffer, {
      storageClass,
      uploadedById: request.authUser!.id,
      altText: fieldVal("altText") ?? null,
      allowPdf: true,
    });
    const assetVariants = await db.select().from(mediaVariants).where(eq(mediaVariants.assetId, asset.id));
    await writeAudit(db, {
      actorUserId: request.authUser!.id, action: "media.upload", resource: "media",
      resourceId: asset.id, metadata: { storageClass, mime: asset.mime }, ip: clientIp(request),
    });
    return reply.status(201).send({ ...asset, variants: assetVariants });
  });

  app.get("/api/v1/admin/media", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "media", "read");
    const q = request.query as { storageClass?: string; page?: string; limit?: string };
    const page = Math.max(1, Number(q.page ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, Number(q.limit ?? "50") || 50));
    const rows = storageClassWhere(db, q.storageClass)
      ? await db.select().from(mediaAssets).where(storageClassWhere(db, q.storageClass)!).orderBy(desc(mediaAssets.createdAt)).limit(limit).offset((page - 1) * limit)
      : await db.select().from(mediaAssets).orderBy(desc(mediaAssets.createdAt)).limit(limit).offset((page - 1) * limit);
    const items = [];
    for (const a of rows) {
      const variants = await db.select().from(mediaVariants).where(eq(mediaVariants.assetId, a.id));
      items.push({ ...a, variants });
    }
    return { items, page, limit };
  });

  app.get<{ Params: { id: string } }>("/api/v1/admin/media/:id", { preHandler: [requireAuth] }, async (request) => {
    requireSuperOrPermitted(request, "media", "read");
    const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, request.params.id)).limit(1);
    if (!asset) throw new ApiError("NOT_FOUND", "Media not found.");
    const variants = await db.select().from(mediaVariants).where(eq(mediaVariants.assetId, asset.id));
    return { ...asset, variants };
  });

  app.delete<{ Params: { id: string } }>("/api/v1/admin/media/:id", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    requireSuperOrPermitted(request, "media", "delete");
    const id = request.params.id;
    const [asset] = await db.select({ id: mediaAssets.id }).from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
    if (!asset) throw new ApiError("NOT_FOUND", "Media not found.");

    const [refCampaign] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.featuredMediaId, id)).limit(1);
    const [refGallery] = await db.select({ id: campaignMedia.id }).from(campaignMedia).where(eq(campaignMedia.mediaId, id)).limit(1);
    const [refDoc] = await db.select({ id: campaignDocuments.id }).from(campaignDocuments).where(eq(campaignDocuments.mediaPrivateId, id)).limit(1);
    const [refNews] = await db.select({ id: newsArticles.id }).from(newsArticles).where(eq(newsArticles.featuredMediaId, id)).limit(1);
    const [refReport] = await db.select({ id: publicReports.id }).from(publicReports).where(eq(publicReports.cardMediaId, id)).limit(1);
    const [refCatIcon] = await db.select({ id: campaignCategories.id }).from(campaignCategories).where(eq(campaignCategories.iconMediaId, id)).limit(1);
    const [refCatImg] = await db.select({ id: campaignCategories.id }).from(campaignCategories).where(eq(campaignCategories.imageMediaId, id)).limit(1);
    if (refCampaign || refGallery || refDoc || refNews || refReport || refCatIcon || refCatImg) {
      throw new ApiError("CONFLICT", "Media is referenced by existing content and cannot be deleted.");
    }
    await deleteMedia(db, deps.mediaRoots, id);
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "media.delete", resource: "media", resourceId: id, ip: clientIp(request) });
    return { ok: true };
  });

  // Public streaming (public assets only). Variant: thumb|card|hero|original.
  app.get<{ Params: { id: string; variant?: string } }>("/api/v1/public/media/:id/:variant?", async (request, reply) => {
    const variant = request.params.variant ?? "original";
    if (!["thumb", "card", "hero", "original"].includes(variant)) {
      throw new ApiError("NOT_FOUND", "Media variant not found.");
    }
    const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, request.params.id)).limit(1);
    if (!asset || asset.storageClass !== "public") {
      throw new ApiError("NOT_FOUND", "Media not found.");
    }
    let rel = asset.relativePath;
    if (variant !== "original") {
      const all = await db.select().from(mediaVariants).where(eq(mediaVariants.assetId, asset.id));
      const picked = all.find((x) => x.variant === variant);
      if (!picked) throw new ApiError("NOT_FOUND", "Media variant not found.");
      rel = picked.relativePath;
    }
    const abs = resolveStoredPath(deps.mediaRoots, "public", rel);
    const bytes = await readFile(abs).catch(() => null);
    if (!bytes) throw new ApiError("NOT_FOUND", "Media bytes not found.");
    reply
      .header("Content-Type", asset.mime)
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .header("X-Content-Type-Options", "nosniff");
    return reply.send(bytes);
  });
}

function storageClassWhere(db: MediaRouteDeps["db"], storageClass: string | undefined) {
  if (storageClass === "public" || storageClass === "private") {
    return eq(mediaAssets.storageClass, storageClass);
  }
  void db;
  return undefined;
}

