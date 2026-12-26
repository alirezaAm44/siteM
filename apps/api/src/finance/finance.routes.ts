import { readFile } from "node:fs/promises";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import PDFDocument from "pdfkit";
import { ApiError } from "../lib/errors.js";
import { writeAudit } from "../lib/audit.js";
import { campaigns } from "../db/schema/campaigns.js";
import {
  campaignDocuments,
  donations,
  expenses,
  savedFilters,
} from "../db/schema/finance.js";
import { auditLogs } from "../db/schema/audit.js";
import { mediaAssets } from "../db/schema/media.js";
import {
  clientIp,
  requireAuth,
  requireCsrf,
  type AuthDeps,
} from "../identity/guards.js";
import {
  andConditions,
  campaignScopeCondition,
} from "../permissions/engine.js";
import type { MediaRoots } from "../media/media.service.js";
import {
  resolveStoredPath,
  storeMedia,
  MAX_UPLOAD_BYTES,
} from "../media/media.service.js";
import {
  appendAdjustment,
  assertFinanceAccess,
  canReadSensitive,
  effectiveAmount,
  loadCampaignRow,
  maskPhone,
  normalizePhone,
  parseMinorAmount,
  serializeDonation,
  serializeExpense,
  SimpleRateLimiter,
  type DonationFilters,
} from "./finance.service.js";
import {
  handlePaymentCallback,
  type PaymentProvider,
} from "./payments.js";
import { campaignCollectedMinor } from "../campaigns/campaigns.routes.js";

/**
 * Financial management routes (Phase 4). Every admin finance query is
 * scope-filtered at SQL level; exports and aggregates reuse the same
 * scope conditions. Originals are never edited/deleted — corrections
 * are adjustment rows. Online donations stay `pending` in R1 (ADR-0006).
 */

export interface FinanceRouteDeps extends AuthDeps {
  mediaRoots: MediaRoots;
  provider: PaymentProvider;
}

function parsePagination(q: { page?: string; limit?: string }) {
  const page = Math.max(1, Number(q.page ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(q.limit ?? "25") || 25));
  return { page, limit };
}

function csvEscape(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function registerFinanceRoutes(app: FastifyInstance, deps: FinanceRouteDeps): void {
  const db = deps.db;
  const publicDonationLimiter = new SimpleRateLimiter(20, 60 * 60 * 1000);

  type ScopedRequest = {
    authUser?: { isSuperAdmin: boolean };
    authGrants?: import("../permissions/engine.js").Grant[];
  };

  function scopeFor(
    request: ScopedRequest,
    resource: "donations" | "expenses" | "financial_documents" | "financial_reports",
    action: string,
    cols: {
      campaignIdCol: typeof donations.campaignId | typeof expenses.campaignId;
      seriesIdCol: typeof campaigns.seriesId;
      categoryIdCol: typeof campaigns.categoryId;
    },
  ) {
    return campaignScopeCondition(
      request.authGrants ?? [],
      Boolean(request.authUser?.isSuperAdmin),
      resource,
      action as never,
      cols,
    );
  }

  const donationCols = {
    campaignIdCol: donations.campaignId,
    seriesIdCol: campaigns.seriesId,
    categoryIdCol: campaigns.categoryId,
  };
  const expenseCols = {
    campaignIdCol: expenses.campaignId,
    seriesIdCol: campaigns.seriesId,
    categoryIdCol: campaigns.categoryId,
  };

  async function scopedDonations(
    request: { authUser?: { isSuperAdmin: boolean }; authGrants?: import("../permissions/engine.js").Grant[] },
    filters: DonationFilters,
    action = "read",
  ) {
    const cond = scopeFor(request, "donations", action, donationCols);
    const parts = [cond];
    if (filters.from) parts.push(sql`${donations.createdAt} >= ${new Date(filters.from)}`);
    if (filters.to) parts.push(sql`${donations.createdAt} <= ${new Date(filters.to)}`);
    if (filters.campaignIds?.length) parts.push(inArray(donations.campaignId, filters.campaignIds));
    if (filters.categoryId) parts.push(eq(campaigns.categoryId, filters.categoryId));
    if (filters.minAmountMinor) parts.push(sql`${donations.amountMinor} >= ${BigInt(filters.minAmountMinor)}`);
    if (filters.maxAmountMinor) parts.push(sql`${donations.amountMinor} <= ${BigInt(filters.maxAmountMinor)}`);
    if (filters.type) parts.push(eq(donations.type, filters.type));
    if (filters.status) parts.push(eq(donations.status, filters.status));
    if (filters.settlementStatus) parts.push(eq(donations.settlementStatus, filters.settlementStatus));
    if (filters.phone) parts.push(eq(donations.donorPhone, normalizePhone(filters.phone)));
    const where = andConditions(...parts);

    const page = filters.page ?? 1;
    const limit = filters.limit ?? 25;
    const rows = await db
      .select({ d: donations, c: campaigns })
      .from(donations)
      .innerJoin(campaigns, eq(donations.campaignId, campaigns.id))
      .where(where)
      .orderBy(desc(donations.createdAt))
      .limit(limit)
      .offset((page - 1) * limit);
    const [countRow] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(donations)
      .innerJoin(campaigns, eq(donations.campaignId, campaigns.id))
      .where(where);
    return { rows, total: Number(countRow?.n ?? 0) };
  }

  async function serializeDonationRows(
    rows: Array<{ d: typeof donations.$inferSelect; c: typeof campaigns.$inferSelect }>,
    request: { authUser?: { isSuperAdmin: boolean }; authGrants?: import("../permissions/engine.js").Grant[] },
  ) {
    const out = [];
    for (const { d, c } of rows) {
      const effective = await effectiveAmount(db, "donation", d.id, d.amountMinor);
      out.push({
        ...serializeDonation(d, {
          readSensitive: canReadSensitive(request.authUser!, request.authGrants ?? [], c),
          effectiveMinor: effective,
        }),
        campaignSlug: c.slug,
      });
    }
    return out;
  }

  /* --------------------------- Public donations --------------------------- */
  app.post<{ Body: { campaignSlug: string; amountMinor: string; donorPhone: string; donorFirstName?: string | null; donorLastName?: string | null; type?: string } }>(
    "/api/v1/public/donations",
    {
      preHandler: [requireCsrf],
      schema: {
        body: {
          type: "object",
          required: ["campaignSlug", "amountMinor", "donorPhone"],
          additionalProperties: false,
          properties: {
            campaignSlug: { type: "string", minLength: 1, maxLength: 80 },
            amountMinor: { type: "string", pattern: "^[0-9]+$" },
            donorPhone: { type: "string", minLength: 5, maxLength: 32 },
            donorFirstName: { type: ["string", "null"], maxLength: 80 },
            donorLastName: { type: ["string", "null"], maxLength: 80 },
            type: { type: "string", enum: ["online"] },
          },
        },
      },
    },
    async (request, reply) => {
      if (!publicDonationLimiter.allow(clientIp(request))) {
        throw new ApiError("RATE_LIMITED", "Too many donation attempts. Please try later.");
      }
      const amount = parseMinorAmount(request.body.amountMinor);
      const phone = normalizePhone(request.body.donorPhone);
      const [campaign] = await db.select().from(campaigns).where(eq(campaigns.slug, request.body.campaignSlug)).limit(1);
      if (!campaign || !["active", "paused"].includes(campaign.status)) {
        throw new ApiError("NOT_FOUND", "Campaign not found.");
      }
      const idempotencyKey =
        (request.headers["idempotency-key"] as string | undefined) ?? null;
      if (idempotencyKey) {
        const [dupe] = await db.select().from(donations).where(eq(donations.idempotencyKey, idempotencyKey)).limit(1);
        if (dupe) {
          return reply.status(200).send({
            id: dupe.id, status: dupe.status, paymentsEnabled: false,
            duplicate: true,
          });
        }
      }
      const [row] = await db.insert(donations).values({
        campaignId: campaign.id,
        amountMinor: amount,
        currency: campaign.currency,
        donorFirstName: request.body.donorFirstName ?? null,
        donorLastName: request.body.donorLastName ?? null,
        donorPhone: phone,
        type: "online",
        source: "website",
        status: "pending",
        settlementStatus: "unsettled",
        idempotencyKey,
      }).returning();
      await writeAudit(db, {
        action: "donations.create_public_pending",
        resource: "donations",
        resourceId: row!.id,
        campaignId: campaign.id,
        metadata: { type: "online" },
        ip: clientIp(request),
      }).catch(() => undefined);
      return reply.status(201).send({
        id: row!.id,
        status: "pending",
        paymentsEnabled: false,
        // R1 honesty: no gateway is connected; this donation is recorded
        // as pending and is NOT counted in public totals.
        message: "Recorded as pending. Online payment activation is coming in a later release.",
      });
    },
  );

  app.post<{ Body: unknown }>(
    "/api/v1/payments/callback/:provider",
    async (request, reply) => {
      // With the R1 unconfigured provider this answers 409 — never a fake success.
      const result = await handlePaymentCallback(db, deps.provider, request.body);
      return reply.send(result);
    },
  );

  /* --------------------------- Admin: donations --------------------------- */
  app.get("/api/v1/admin/donations", { preHandler: [requireAuth] }, async (request) => {
    const q = request.query as Record<string, string>;
    const { page, limit } = parsePagination(q);
    const filters: DonationFilters = {
      from: q.from, to: q.to,
      campaignIds: q.campaignId ? [q.campaignId] : q.campaignIds ? q.campaignIds.split(",") : undefined,
      categoryId: q.categoryId,
      minAmountMinor: q.minAmount, maxAmountMinor: q.maxAmount,
      type: q.type, status: q.status, settlementStatus: q.settlementStatus,
      phone: q.phone, page, limit,
    };
    const { rows, total } = await scopedDonations(request, filters);
    return { items: await serializeDonationRows(rows, request), page, limit, total };
  });

  app.post<{ Body: { campaignId: string; amountMinor: string; donorPhone: string; donorFirstName?: string | null; donorLastName?: string | null; type: string; paymentReference?: string | null; notes?: string | null } }>(
    "/api/v1/admin/donations/manual",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object",
          required: ["campaignId", "amountMinor", "donorPhone", "type"],
          additionalProperties: false,
          properties: {
            campaignId: { type: "string", format: "uuid" },
            amountMinor: { type: "string", pattern: "^[0-9]+$" },
            donorPhone: { type: "string", minLength: 5, maxLength: 32 },
            donorFirstName: { type: ["string", "null"], maxLength: 80 },
            donorLastName: { type: ["string", "null"], maxLength: 80 },
            type: { type: "string", enum: ["online", "bank_transfer", "cash", "organisation", "non_cash"] },
            paymentReference: { type: ["string", "null"], maxLength: 200 },
            notes: { type: ["string", "null"], maxLength: 2000 },
          },
        },
      },
    },
    async (request, reply) => {
      const campaign = await loadCampaignRow(db, request.body.campaignId);
      assertFinanceAccess(request.authUser!, request.authGrants ?? [], "donations", "create", campaign);
      if (campaign.status === "archived") {
        throw new ApiError("CONFLICT", "Cannot record donations for an archived campaign.");
      }
      const now = new Date();
      const [row] = await db.insert(donations).values({
        campaignId: campaign.id,
        amountMinor: parseMinorAmount(request.body.amountMinor),
        currency: campaign.currency,
        donorFirstName: request.body.donorFirstName ?? null,
        donorLastName: request.body.donorLastName ?? null,
        donorPhone: normalizePhone(request.body.donorPhone),
        type: request.body.type,
        source: "manual",
        status: "confirmed",
        settlementStatus: request.body.type === "online" ? "unsettled" : "settled",
        settledAt: request.body.type === "online" ? null : now,
        paymentReference: request.body.paymentReference ?? null,
        notes: request.body.notes ?? null,
        createdByUserId: request.authUser!.id,
        confirmedById: request.authUser!.id,
        confirmedAt: now,
      }).returning();
      await writeAudit(db, {
        actorUserId: request.authUser!.id, action: "donations.create_manual",
        resource: "donations", resourceId: row!.id, campaignId: campaign.id,
        metadata: { type: row!.type, amountMinor: String(row!.amountMinor) },
        ip: clientIp(request),
      });
      return reply.status(201).send(
        serializeDonation(row!, { readSensitive: canReadSensitive(request.authUser!, request.authGrants ?? [], campaign) }),
      );
    },
  );

  app.post<{ Params: { id: string }; Body: { kind: string; deltaMinor?: string; reason: string } }>(
    "/api/v1/admin/donations/:id/adjustments",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      const [donation] = await db.select().from(donations).where(eq(donations.id, request.params.id)).limit(1);
      if (!donation) throw new ApiError("NOT_FOUND", "Donation not found.");
      const campaign = await loadCampaignRow(db, donation.campaignId);
      assertFinanceAccess(request.authUser!, request.authGrants ?? [], "donations", "update", campaign);
      const kind = request.body.kind === "reversal" ? "reversal" : "adjustment";
      const effective = await effectiveAmount(db, "donation", donation.id, donation.amountMinor);
      let delta: bigint;
      if (kind === "reversal") {
        delta = -effective; // server-computed full reversal
      } else {
        if (!request.body.deltaMinor || !/^-?\d+$/.test(request.body.deltaMinor) || BigInt(request.body.deltaMinor) === 0n) {
          throw new ApiError("VALIDATION", "deltaMinor (non-zero signed integer string) is required for adjustments.");
        }
        delta = BigInt(request.body.deltaMinor);
      }
      const adj = await appendAdjustment(db, {
        subjectType: "donation", subjectId: donation.id, kind, deltaMinor: delta,
        reason: request.body.reason, createdById: request.authUser!.id,
      });
      const newEffective = effective + delta;
      if (kind === "reversal" && newEffective === 0n && donation.status === "confirmed") {
        await db.update(donations).set({ status: "reversed" }).where(eq(donations.id, donation.id));
      }
      await writeAudit(db, {
        actorUserId: request.authUser!.id, action: "donations.adjustment",
        resource: "donations", resourceId: donation.id, campaignId: campaign.id,
        metadata: { kind, deltaMinor: String(delta) },
        ip: clientIp(request),
      });
      return reply.status(201).send({ ...adj, deltaMinor: String(adj.deltaMinor), effectiveAmountMinor: String(newEffective) });
    },
  );

  /* ---------------------------- Admin: expenses ---------------------------- */
  app.get("/api/v1/admin/expenses", { preHandler: [requireAuth] }, async (request) => {
    const q = request.query as { campaignId?: string; status?: string; page?: string; limit?: string };
    const { page, limit } = parsePagination(q);
    const cond = scopeFor(request, "expenses", "read", expenseCols);
    const parts = [cond];
    if (q.campaignId) parts.push(eq(expenses.campaignId, q.campaignId));
    if (q.status) parts.push(eq(expenses.status, q.status));
    const where = andConditions(...parts);
    const rows = await db.select({ e: expenses, c: campaigns }).from(expenses)
      .innerJoin(campaigns, eq(expenses.campaignId, campaigns.id))
      .where(where).orderBy(desc(expenses.createdAt)).limit(limit).offset((page - 1) * limit);
    const [countRow] = await db.select({ n: sql<number>`count(*)::int` }).from(expenses)
      .innerJoin(campaigns, eq(expenses.campaignId, campaigns.id)).where(where);
    const items = [];
    for (const { e } of rows) {
      items.push(serializeExpense(e, await effectiveAmount(db, "expense", e.id, e.amountMinor)));
    }
    return { items, page, limit, total: Number(countRow?.n ?? 0) };
  });

  app.post<{ Body: { campaignId: string; amountMinor: string; category: string; description: string; occurredOn: string } }>(
    "/api/v1/admin/expenses",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object", required: ["campaignId", "amountMinor", "category", "description", "occurredOn"],
          additionalProperties: false,
          properties: {
            campaignId: { type: "string", format: "uuid" },
            amountMinor: { type: "string", pattern: "^[0-9]+$" },
            category: { type: "string", minLength: 1, maxLength: 120 },
            description: { type: "string", minLength: 1, maxLength: 2000 },
            occurredOn: { type: "string", format: "date" },
          },
        },
      },
    },
    async (request, reply) => {
      const campaign = await loadCampaignRow(db, request.body.campaignId);
      assertFinanceAccess(request.authUser!, request.authGrants ?? [], "expenses", "create", campaign);
      const [row] = await db.insert(expenses).values({
        campaignId: campaign.id,
        amountMinor: parseMinorAmount(request.body.amountMinor),
        currency: campaign.currency,
        category: request.body.category,
        description: request.body.description,
        occurredOn: request.body.occurredOn,
        status: "draft",
        createdById: request.authUser!.id,
      }).returning();
      await writeAudit(db, {
        actorUserId: request.authUser!.id, action: "expenses.create",
        resource: "expenses", resourceId: row!.id, campaignId: campaign.id,
        metadata: { amountMinor: String(row!.amountMinor) }, ip: clientIp(request),
      });
      return reply.status(201).send(serializeExpense(row!));
    },
  );

  async function loadExpense(id: string) {
    const [e] = await db.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    if (!e) throw new ApiError("NOT_FOUND", "Expense not found.");
    return e;
  }

  app.post<{ Params: { id: string } }>("/api/v1/admin/expenses/:id/submit", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const e = await loadExpense(request.params.id);
    const campaign = await loadCampaignRow(db, e.campaignId);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "expenses", "update", campaign);
    if (e.status !== "draft" && e.status !== "rejected") throw new ApiError("CONFLICT", `Expense in status ${e.status} cannot be submitted.`);
    await db.update(expenses).set({ status: "pending_approval" }).where(eq(expenses.id, e.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "expenses.submit", resource: "expenses", resourceId: e.id, campaignId: campaign.id, ip: clientIp(request) });
    return { ok: true, status: "pending_approval" };
  });

  app.post<{ Params: { id: string }; Body?: { note?: string } }>("/api/v1/admin/expenses/:id/approve", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const e = await loadExpense(request.params.id);
    const campaign = await loadCampaignRow(db, e.campaignId);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "expenses", "approve", campaign);
    if (e.createdById === request.authUser!.id) {
      throw new ApiError("FORBIDDEN", "Maker-checker: the creator cannot approve their own expense.");
    }
    if (e.status !== "pending_approval") throw new ApiError("CONFLICT", `Expense in status ${e.status} cannot be approved.`);
    await db.update(expenses).set({
      status: "approved", approvedById: request.authUser!.id, approvedAt: new Date(),
      approvalNote: request.body?.note ?? e.approvalNote,
    }).where(eq(expenses.id, e.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "expenses.approve", resource: "expenses", resourceId: e.id, campaignId: campaign.id, ip: clientIp(request) });
    return { ok: true, status: "approved" };
  });

  app.post<{ Params: { id: string }; Body?: { note?: string } }>("/api/v1/admin/expenses/:id/reject", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const e = await loadExpense(request.params.id);
    const campaign = await loadCampaignRow(db, e.campaignId);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "expenses", "approve", campaign);
    if (e.status !== "pending_approval") throw new ApiError("CONFLICT", `Expense in status ${e.status} cannot be rejected.`);
    await db.update(expenses).set({ status: "rejected", approvalNote: request.body?.note ?? null }).where(eq(expenses.id, e.id));
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "expenses.reject", resource: "expenses", resourceId: e.id, campaignId: campaign.id, ip: clientIp(request) });
    return { ok: true, status: "rejected" };
  });

  app.post<{ Params: { id: string }; Body: { kind: string; deltaMinor?: string; reason: string } }>(
    "/api/v1/admin/expenses/:id/adjustments",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      const e = await loadExpense(request.params.id);
      const campaign = await loadCampaignRow(db, e.campaignId);
      assertFinanceAccess(request.authUser!, request.authGrants ?? [], "expenses", "update", campaign);
      const kind = request.body.kind === "reversal" ? "reversal" : "adjustment";
      const effective = await effectiveAmount(db, "expense", e.id, e.amountMinor);
      let delta: bigint;
      if (kind === "reversal") {
        delta = -effective;
      } else {
        if (!request.body.deltaMinor || !/^-?\d+$/.test(request.body.deltaMinor) || BigInt(request.body.deltaMinor) === 0n) {
          throw new ApiError("VALIDATION", "deltaMinor (non-zero signed integer string) is required.");
        }
        delta = BigInt(request.body.deltaMinor);
      }
      const adj = await appendAdjustment(db, {
        subjectType: "expense", subjectId: e.id, kind, deltaMinor: delta,
        reason: request.body.reason, createdById: request.authUser!.id,
      });
      await writeAudit(db, { actorUserId: request.authUser!.id, action: "expenses.adjustment", resource: "expenses", resourceId: e.id, campaignId: campaign.id, metadata: { kind, deltaMinor: String(delta) }, ip: clientIp(request) });
      return reply.status(201).send({ ...adj, deltaMinor: String(adj.deltaMinor), effectiveAmountMinor: String(effective + delta) });
    },
  );

  /* ---------------------- Campaign financial file ---------------------- */
  app.get<{ Params: { id: string } }>("/api/v1/admin/campaigns/:id/financial-file", { preHandler: [requireAuth] }, async (request) => {
    const campaign = await loadCampaignRow(db, request.params.id);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "donations", "read", campaign);

    const donationRows = await db.select().from(donations)
      .where(eq(donations.campaignId, campaign.id)).orderBy(desc(donations.createdAt)).limit(500);
    const expenseRows = await db.select().from(expenses)
      .where(eq(expenses.campaignId, campaign.id)).orderBy(desc(expenses.createdAt)).limit(500);
    const docRows = await db.select({
      id: campaignDocuments.id, kind: campaignDocuments.kind,
      mediaId: campaignDocuments.mediaPrivateId, createdAt: campaignDocuments.createdAt,
      mime: mediaAssets.mime, sizeBytes: mediaAssets.sizeBytes,
    }).from(campaignDocuments)
      .innerJoin(mediaAssets, eq(campaignDocuments.mediaPrivateId, mediaAssets.id))
      .where(eq(campaignDocuments.campaignId, campaign.id))
      .orderBy(desc(campaignDocuments.createdAt));

    let confirmedTotal = 0n;
    const sensitive = canReadSensitive(request.authUser!, request.authGrants ?? [], campaign);
    const donationItems = [];
    for (const d of donationRows) {
      const eff = await effectiveAmount(db, "donation", d.id, d.amountMinor);
      if (d.status === "confirmed") confirmedTotal += eff;
      donationItems.push(serializeDonation(d, { readSensitive: sensitive, effectiveMinor: eff }));
    }
    let approvedExpenseTotal = 0n;
    const expenseItems = [];
    for (const e of expenseRows) {
      const eff = await effectiveAmount(db, "expense", e.id, e.amountMinor);
      if (e.status === "approved") approvedExpenseTotal += eff;
      expenseItems.push(serializeExpense(e, eff));
    }
    const collected = await campaignCollectedMinor(db, campaign.id);
    const history = await db.select({
      id: auditLogs.id, action: auditLogs.action, actorUserId: auditLogs.actorUserId,
      metadataJson: auditLogs.metadataJson, createdAt: auditLogs.createdAt,
    }).from(auditLogs).where(eq(auditLogs.campaignId, campaign.id)).orderBy(desc(auditLogs.createdAt)).limit(100);

    return {
      campaign: {
        id: campaign.id, slug: campaign.slug, status: campaign.status,
        targetMinor: String(campaign.targetMinor), currency: campaign.currency,
        internalNotes: campaign.internalNotes,
      },
      totals: {
        collectedMinor: String(collected),
        confirmedDonationsMinor: String(confirmedTotal),
        approvedExpensesMinor: String(approvedExpenseTotal),
        balanceMinor: String(collected - approvedExpenseTotal),
        currency: campaign.currency,
      },
      donations: donationItems,
      expenses: expenseItems,
      documents: docRows,
      auditHistory: history,
    };
  });

  /* --------------------------- Documents --------------------------- */
  app.post<{ Params: { id: string } }>("/api/v1/admin/campaigns/:id/documents", { preHandler: [requireAuth, requireCsrf] }, async (request, reply) => {
    const campaign = await loadCampaignRow(db, request.params.id);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "financial_documents", "create", campaign);
    const file = await (request as unknown as {
      file: () => Promise<import("@fastify/multipart").MultipartFile>;
    }).file();
    if (!file) throw new ApiError("VALIDATION", "Multipart file field is required.");
    const buffer = await file.toBuffer();
    const kindRaw = (file.fields?.kind as { value?: string } | undefined)?.value;
    const kind = ["donation_proof", "expense_invoice", "report_source", "other"].includes(kindRaw ?? "")
      ? (kindRaw as string) : "other";
    const asset = await storeMedia(db, deps.mediaRoots, buffer, {
      storageClass: "private", uploadedById: request.authUser!.id, allowPdf: true,
    });
    const [doc] = await db.insert(campaignDocuments).values({
      campaignId: campaign.id, mediaPrivateId: asset.id, kind,
      uploadedById: request.authUser!.id,
    }).returning();
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "financial_documents.upload", resource: "financial_documents", resourceId: doc!.id, campaignId: campaign.id, metadata: { mime: asset.mime, sizeBytes: asset.sizeBytes }, ip: clientIp(request) });
    return reply.status(201).send({ documentId: doc!.id, mediaId: asset.id, mime: asset.mime, sizeBytes: asset.sizeBytes, kind });
  });

  app.get<{ Params: { id: string } }>("/api/v1/admin/campaigns/:id/documents", { preHandler: [requireAuth] }, async (request) => {
    const campaign = await loadCampaignRow(db, request.params.id);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "financial_documents", "read", campaign);
    const rows = await db.select({
      id: campaignDocuments.id, kind: campaignDocuments.kind, createdAt: campaignDocuments.createdAt,
      mediaId: campaignDocuments.mediaPrivateId, mime: mediaAssets.mime, sizeBytes: mediaAssets.sizeBytes,
    }).from(campaignDocuments).innerJoin(mediaAssets, eq(campaignDocuments.mediaPrivateId, mediaAssets.id))
      .where(eq(campaignDocuments.campaignId, campaign.id)).orderBy(desc(campaignDocuments.createdAt));
    return { items: rows };
  });

  app.get<{ Params: { id: string; docId: string } }>("/api/v1/admin/campaigns/:id/documents/:docId/download", { preHandler: [requireAuth] }, async (request, reply) => {
    const campaign = await loadCampaignRow(db, request.params.id);
    // 404 (not 403) for out-of-scope campaigns — no existence oracle (E5).
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "financial_documents", "read", campaign);
    const [doc] = await db.select().from(campaignDocuments)
      .where(and(eq(campaignDocuments.id, request.params.docId), eq(campaignDocuments.campaignId, campaign.id))).limit(1);
    if (!doc) throw new ApiError("NOT_FOUND", "Document not found.");
    const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, doc.mediaPrivateId)).limit(1);
    if (!asset || asset.storageClass !== "private") throw new ApiError("NOT_FOUND", "Document not found.");
    const abs = resolveStoredPath(deps.mediaRoots, "private", asset.relativePath);
    const bytes = await readFile(abs).catch(() => null);
    if (!bytes) throw new ApiError("NOT_FOUND", "Document bytes not found.");
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "financial_documents.download", resource: "financial_documents", resourceId: doc.id, campaignId: campaign.id, ip: clientIp(request) });
    const filename = `${campaign.slug}-${doc.id}.${asset.relativePath.split(".").pop() ?? "bin"}`;
    reply
      .header("Content-Type", asset.mime)
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .header("Cache-Control", "no-store");
    return reply.send(bytes);
  });

  /* --------------------------- Aggregates --------------------------- */
  app.get("/api/v1/admin/financial/aggregates", { preHandler: [requireAuth] }, async (request) => {
    const q = request.query as { from?: string; to?: string; campaignId?: string; categoryId?: string };
    const from = q.from ? new Date(q.from) : new Date("2000-01-01T00:00:00Z");
    const to = q.to ? new Date(q.to) : new Date();
    const donationCond = scopeFor(request, "donations", "read", donationCols);
    const expenseCond = campaignScopeCondition(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), "expenses", "read", {
      campaignIdCol: expenses.campaignId, seriesIdCol: campaigns.seriesId, categoryIdCol: campaigns.categoryId,
    });
    const extraD: ReturnType<typeof sql>[] = [sql`${donations.status} = 'confirmed'`, sql`${donations.createdAt} >= ${from}`, sql`${donations.createdAt} <= ${to}`];
    if (q.campaignId) extraD.push(sql`${donations.campaignId} = ${q.campaignId}`);
    if (q.categoryId) extraD.push(sql`${campaigns.categoryId} = ${q.categoryId}`);
    const extraE: ReturnType<typeof sql>[] = [sql`${expenses.status} = 'approved'`, sql`${expenses.occurredOn} >= ${from.toISOString().slice(0, 10)}::date`, sql`${expenses.occurredOn} <= ${to.toISOString().slice(0, 10)}::date`];
    if (q.campaignId) extraE.push(sql`${expenses.campaignId} = ${q.campaignId}`);
    if (q.categoryId) extraE.push(sql`${campaigns.categoryId} = ${q.categoryId}`);

    const adjDon = sql`(select subject_id, sum(delta_minor) as adj from financial_adjustments where subject_type = 'donation' group by subject_id)`;
    const adjExp = sql`(select subject_id, sum(delta_minor) as adj from financial_adjustments where subject_type = 'expense' group by subject_id)`;

    const monthlyDonations = await db.execute(sql`
      select to_char(donations.created_at, 'YYYY-MM') as month,
             coalesce(sum(donations.amount_minor + coalesce(a.adj,0)),0) as total_minor,
             count(*)::int as count
      from donations
      join campaigns on campaigns.id = donations.campaign_id
      left join ${adjDon} a on a.subject_id = donations.id
      where ${andConditions(donationCond, ...extraD.map((e) => sql`${e}`))}
      group by month order by month`);
    const monthlyExpenses = await db.execute(sql`
      select to_char(expenses.occurred_on::timestamp, 'YYYY-MM') as month,
             coalesce(sum(expenses.amount_minor + coalesce(a.adj,0)),0) as total_minor,
             count(*)::int as count
      from expenses
      join campaigns on campaigns.id = expenses.campaign_id
      left join ${adjExp} a on a.subject_id = expenses.id
      where ${andConditions(expenseCond, ...extraE.map((e) => sql`${e}`))}
      group by month order by month`);

    const campaignCond = campaignScopeCondition(request.authGrants ?? [], Boolean(request.authUser?.isSuperAdmin), "donations", "read", {
      campaignIdCol: campaigns.id, seriesIdCol: campaigns.seriesId, categoryIdCol: campaigns.categoryId,
    });
    const byCampaignRows = await db
      .select({ id: campaigns.id, slug: campaigns.slug, targetMinor: campaigns.targetMinor, status: campaigns.status })
      .from(campaigns).where(campaignCond).limit(200);
    const byCampaign = [];
    for (const c of byCampaignRows) {
      const collected = await campaignCollectedMinor(db, c.id);
      byCampaign.push({
        campaignId: c.id, slug: c.slug, status: c.status,
        targetMinor: String(c.targetMinor), collectedMinor: String(collected),
      });
    }

    const cashRowRaw = await db.execute(sql`
      select
        coalesce(sum(case when donations.type <> 'non_cash' then donations.amount_minor + coalesce(a.adj,0) else 0 end),0) as cash_minor,
        coalesce(sum(case when donations.type = 'non_cash' then donations.amount_minor + coalesce(a.adj,0) else 0 end),0) as non_cash_minor
      from donations
      join campaigns on campaigns.id = donations.campaign_id
      left join ${adjDon} a on a.subject_id = donations.id
      where ${andConditions(donationCond, sql`${donations.status} = 'confirmed'`)}`);

    const cash = rowsOfAgg(cashRowRaw)[0] as { cash_minor?: unknown; non_cash_minor?: unknown } | undefined;

    return {
      monthlyDonations: rowsOfAgg(monthlyDonations),
      monthlyExpenses: rowsOfAgg(monthlyExpenses),
      byCampaign,
      cashVsNonCash: {
        cashMinor: String(cash?.cash_minor ?? "0"),
        nonCashMinor: String(cash?.non_cash_minor ?? "0"),
      },
    };
  });

  /* ----------------------------- Exports ----------------------------- */
  app.get("/api/v1/admin/exports/donations.csv", { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as Record<string, string>;
    const { limit } = parsePagination({ ...q, limit: "100" });
    const filters: DonationFilters = {
      from: q.from, to: q.to,
      campaignIds: q.campaignId ? [q.campaignId] : undefined,
      categoryId: q.categoryId, minAmountMinor: q.minAmount, maxAmountMinor: q.maxAmount,
      type: q.type, status: q.status, settlementStatus: q.settlementStatus, phone: q.phone,
      page: 1, limit,
    };
    const { rows, total } = await scopedDonations(request, filters, "export");
    const header = ["id", "created_at", "campaign_slug", "amount_minor", "effective_amount_minor", "currency", "type", "status", "settlement_status", "donor_first_name", "donor_last_name", "donor_phone", "transaction_id"];
    const lines = [header.join(",")];
    for (const { d, c } of rows) {
      const eff = await effectiveAmount(db, "donation", d.id, d.amountMinor);
      const sensitive = canReadSensitive(request.authUser!, request.authGrants ?? [], c);
      lines.push([
        d.id, d.createdAt.toISOString(), c.slug, String(d.amountMinor), String(eff), d.currency,
        d.type, d.status, d.settlementStatus,
        d.donorFirstName ?? "", d.donorLastName ?? "",
        sensitive ? d.donorPhone : maskPhone(d.donorPhone),
        d.transactionId ?? "",
      ].map((v) => csvEscape(String(v))).join(","));
    }
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "donations.export_csv", resource: "donations", metadata: { rows: total }, ip: clientIp(request) });
    reply.header("Content-Type", "text/csv; charset=utf-8").header("Content-Disposition", 'attachment; filename="donations.csv"');
    return "\ufeff" + lines.join("\n");
  });

  app.get("/api/v1/admin/exports/donations.xlsx", { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as Record<string, string>;
    const { rows, total } = await scopedDonations(request, {
      from: q.from, to: q.to, status: q.status, type: q.type,
      campaignIds: q.campaignId ? [q.campaignId] : undefined,
      page: 1, limit: 100,
    }, "export");
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Donations");
    ws.columns = [
      { header: "ID", key: "id" }, { header: "Created At", key: "created" },
      { header: "Campaign", key: "campaign" }, { header: "Amount (minor)", key: "amount" },
      { header: "Effective (minor)", key: "effective" }, { header: "Currency", key: "currency" },
      { header: "Type", key: "type" }, { header: "Status", key: "status" },
      { header: "Donor Phone", key: "phone" },
    ];
    for (const { d, c } of rows) {
      const eff = await effectiveAmount(db, "donation", d.id, d.amountMinor);
      const sensitive = canReadSensitive(request.authUser!, request.authGrants ?? [], c);
      ws.addRow({
        id: d.id, created: d.createdAt.toISOString(), campaign: c.slug,
        amount: String(d.amountMinor), effective: String(eff), currency: d.currency,
        type: d.type, status: d.status,
        phone: sensitive ? d.donorPhone : maskPhone(d.donorPhone),
      });
    }
    const buffer = await wb.xlsx.writeBuffer();
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "donations.export_xlsx", resource: "donations", metadata: { rows: total }, ip: clientIp(request) });
    reply
      .header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .header("Content-Disposition", 'attachment; filename="donations.xlsx"');
    return reply.send(Buffer.from(buffer as unknown as Uint8Array));
  });

  app.get<{ Params: { id: string } }>("/api/v1/admin/exports/campaign/:id.pdf", { preHandler: [requireAuth] }, async (request, reply) => {
    const campaign = await loadCampaignRow(db, request.params.id);
    assertFinanceAccess(request.authUser!, request.authGrants ?? [], "financial_reports", "export", campaign);
    const collected = await campaignCollectedMinor(db, campaign.id);
    const donationRows = await db.select().from(donations).where(eq(donations.campaignId, campaign.id)).orderBy(desc(donations.createdAt)).limit(500);
    const expenseRows = await db.select().from(expenses).where(and(eq(expenses.campaignId, campaign.id), eq(expenses.status, "approved"))).orderBy(desc(expenses.createdAt)).limit(500);
    let expenseTotal = 0n;
    const expenseItems = [];
    for (const e of expenseRows) {
      const eff = await effectiveAmount(db, "expense", e.id, e.amountMinor);
      expenseTotal += eff;
      expenseItems.push({ e, eff });
    }

    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ size: "A4", margin: 40, compress: false });
    const done = new Promise<void>((resolve) => {
      doc.on("data", (c: Buffer) => chunks.push(c));
      doc.on("end", () => resolve());
    });
    // Note: labels are Latin-script because pdfkit has no Arabic/Persian
    // shaping; localized full data is available via Excel/CSV exports.
    doc.fontSize(16).text(`Miandar Khedmat - Campaign Financial Report`);
    doc.fontSize(12).text(`Campaign: ${campaign.slug}  Status: ${campaign.status}  Currency: ${campaign.currency}`);
    doc.moveDown();
    doc.text(`Collected (confirmed, effective): ${collected.toString()}`);
    doc.text(`Approved expenses (effective): ${expenseTotal.toString()}`);
    doc.text(`Balance: ${(collected - expenseTotal).toString()}`);
    doc.text(`Target: ${campaign.targetMinor.toString()}`);
    doc.moveDown().fontSize(13).text("Donations");
    doc.fontSize(9);
    for (const d of donationRows) {
      const eff = await effectiveAmount(db, "donation", d.id, d.amountMinor);
      doc.text(`${d.createdAt.toISOString().slice(0, 10)}  ${String(eff).padStart(12)}  ${d.type}  ${d.status}  ${d.donorPhone}`);
    }
    doc.moveDown().fontSize(13).text("Approved expenses");
    doc.fontSize(9);
    for (const { e, eff } of expenseItems) {
      doc.text(`${e.occurredOn}  ${String(eff).padStart(12)}  ${e.category}  ${e.description.slice(0, 60)}`);
    }
    doc.end();
    await done;
    const pdf = Buffer.concat(chunks);
    await writeAudit(db, { actorUserId: request.authUser!.id, action: "financial_reports.export_pdf", resource: "financial_reports", resourceId: campaign.id, campaignId: campaign.id, metadata: { donations: donationRows.length, expenses: expenseItems.length }, ip: clientIp(request) });
    reply
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `attachment; filename="campaign-${campaign.slug}-financial.pdf"`)
      .header("Cache-Control", "no-store");
    return reply.send(pdf);
  });

  /* ---------------------------- Saved filters ---------------------------- */
  app.get("/api/v1/admin/saved-filters", { preHandler: [requireAuth] }, async (request) => {
    const rows = await db.select().from(savedFilters).where(eq(savedFilters.userId, request.authUser!.id)).orderBy(desc(savedFilters.createdAt));
    return { items: rows };
  });

  app.post<{ Body: { name: string; filterJson: Record<string, unknown> } }>(
    "/api/v1/admin/saved-filters",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object", required: ["name", "filterJson"], additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 120 },
            filterJson: { type: "object" },
          },
        },
      },
    },
    async (request, reply) => {
      const [row] = await db.insert(savedFilters).values({
        userId: request.authUser!.id, name: request.body.name, filterJson: request.body.filterJson,
      }).returning().catch(() => { throw new ApiError("CONFLICT", "A saved filter with this name already exists."); });
      return reply.status(201).send(row);
    },
  );

  app.delete<{ Params: { id: string } }>("/api/v1/admin/saved-filters/:id", { preHandler: [requireAuth, requireCsrf] }, async (request) => {
    const [row] = await db.select().from(savedFilters).where(eq(savedFilters.id, request.params.id)).limit(1);
    if (!row || row.userId !== request.authUser!.id) throw new ApiError("NOT_FOUND", "Saved filter not found.");
    await db.delete(savedFilters).where(eq(savedFilters.id, row.id));
    return { ok: true };
  });
}

function rowsOfAgg(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result as Array<Record<string, unknown>>;
  const rows = (result as { rows?: unknown[] }).rows;
  return (rows ?? []) as Array<Record<string, unknown>>;
}

