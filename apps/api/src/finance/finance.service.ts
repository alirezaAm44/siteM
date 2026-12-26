import { and, eq, sql } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { campaigns } from "../db/schema/campaigns.js";
import {
  donations,
  expenses,
  financialAdjustments,
} from "../db/schema/finance.js";
import {
  campaignScopeAllows,
  type Grant,
} from "../permissions/engine.js";

/**
 * Finance domain logic (Phase 4). Invariants: integer minor units only;
 * corrections are adjustment rows (never edits/deletes of originals);
 * public totals count confirmed donations' effective amounts only.
 */

export function normalizePhone(raw: string): string {
  const latin = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  let digits = latin.replace(/[^\d]/g, "");
  if (digits.startsWith("0098")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("98") && digits.length === 12) digits = "0" + digits.slice(2);
  if (!/^09\d{9}$/.test(digits)) {
    throw new ApiError(
      "VALIDATION",
      "A valid Iranian mobile number (09xxxxxxxxx) is required.",
    );
  }
  return digits;
}

export function parseMinorAmount(value: string, field = "amountMinor"): bigint {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError("VALIDATION", `${field} must be an integer amount in minor units.`);
  }
  const n = BigInt(value);
  if (n <= 0n) throw new ApiError("VALIDATION", `${field} must be greater than zero.`);
  return n;
}

export function maskPhone(phone: string): string {
  if (phone.length < 6) return "•••";
  return `${phone.slice(0, 4)}•••${phone.slice(-2)}`;
}

export interface DonationFilters {
  from?: string | undefined;
  to?: string | undefined;
  campaignIds?: string[] | undefined;
  categoryId?: string | undefined;
  minAmountMinor?: string | undefined;
  maxAmountMinor?: string | undefined;
  type?: string | undefined;
  status?: string | undefined;
  settlementStatus?: string | undefined;
  phone?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

type CampaignRow = typeof campaigns.$inferSelect;

export function assertFinanceAccess(
  user: { isSuperAdmin: boolean },
  grants: Grant[],
  resource: "donations" | "expenses" | "financial_documents" | "financial_reports",
  action: string,
  campaign: CampaignRow,
): void {
  const ref = { campaignId: campaign.id, seriesId: campaign.seriesId, categoryId: campaign.categoryId };
  if (campaignScopeAllows(grants, user.isSuperAdmin, resource, action as never, ref)) return;
  const readable =
    campaignScopeAllows(grants, user.isSuperAdmin, resource, "read" as never, ref) ||
    campaignScopeAllows(grants, user.isSuperAdmin, "campaigns", "read", ref);
  if (readable) {
    throw new ApiError("FORBIDDEN", `Missing permission: ${resource}:${action}`);
  }
  throw new ApiError("NOT_FOUND", "Campaign not found.");
}

export function canReadSensitive(
  user: { isSuperAdmin: boolean },
  grants: Grant[],
  campaign: CampaignRow,
): boolean {
  return campaignScopeAllows(grants, user.isSuperAdmin, "donations", "read_sensitive", {
    campaignId: campaign.id,
    seriesId: campaign.seriesId,
    categoryId: campaign.categoryId,
  });
}

export async function loadCampaignRow(
  db: Database,
  campaignId: string,
): Promise<CampaignRow> {
  const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
  if (!row) throw new ApiError("NOT_FOUND", "Campaign not found.");
  return row;
}

/** Effective amount of one donation/expense including adjustments. */
export async function effectiveAmount(
  db: Database,
  subjectType: "donation" | "expense",
  subjectId: string,
  baseMinor: bigint,
): Promise<bigint> {
  const [row] = await db
    .select({ total: sql`coalesce(sum(${financialAdjustments.deltaMinor}),0)` })
    .from(financialAdjustments)
    .where(
      and(
        eq(financialAdjustments.subjectType, subjectType),
        eq(financialAdjustments.subjectId, subjectId),
      ),
    );
  return baseMinor + BigInt(String(row?.total ?? "0"));
}

export async function appendAdjustment(
  db: Database,
  input: {
    subjectType: "donation" | "expense";
    subjectId: string;
    kind: "reversal" | "adjustment";
    deltaMinor: bigint;
    reason: string;
    createdById: string;
  },
): Promise<typeof financialAdjustments.$inferSelect> {
  if (!input.reason.trim()) {
    throw new ApiError("VALIDATION", "A reason is required for financial adjustments.");
  }
  const [row] = await db.insert(financialAdjustments).values({
    subjectType: input.subjectType,
    subjectId: input.subjectId,
    kind: input.kind,
    deltaMinor: input.deltaMinor,
    reason: input.reason.trim(),
    createdById: input.createdById,
  }).returning();
  return row!;
}

export function serializeDonation(
  d: typeof donations.$inferSelect,
  opts: { readSensitive: boolean; effectiveMinor?: bigint },
) {
  return {
    id: d.id,
    campaignId: d.campaignId,
    amountMinor: String(d.amountMinor),
    ...(opts.effectiveMinor !== undefined
      ? { effectiveAmountMinor: String(opts.effectiveMinor) }
      : {}),
    currency: d.currency,
    donorFirstName: d.donorFirstName,
    donorLastName: d.donorLastName,
    donorPhone: opts.readSensitive ? d.donorPhone : maskPhone(d.donorPhone),
    type: d.type,
    source: d.source,
    status: d.status,
    settlementStatus: d.settlementStatus,
    settledAt: d.settledAt,
    paymentReference: d.paymentReference,
    transactionId: d.transactionId,
    confirmedAt: d.confirmedAt,
    notes: d.notes,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export function serializeExpense(
  e: typeof expenses.$inferSelect,
  effectiveMinor?: bigint,
) {
  return {
    id: e.id,
    campaignId: e.campaignId,
    amountMinor: String(e.amountMinor),
    ...(effectiveMinor !== undefined
      ? { effectiveAmountMinor: String(effectiveMinor) }
      : {}),
    currency: e.currency,
    category: e.category,
    description: e.description,
    occurredOn: e.occurredOn,
    status: e.status,
    createdById: e.createdById,
    approvedById: e.approvedById,
    approvedAt: e.approvedAt,
    approvalNote: e.approvalNote,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

/** Simple fixed-window limiter for the anonymous public donation endpoint. */
export class SimpleRateLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(
    private readonly maxPerWindow: number,
    private readonly windowMs: number,
  ) {}
  allow(key: string, now = Date.now()): boolean {
    const window = this.hits.get(key)?.filter((t) => now - t < this.windowMs) ?? [];
    if (window.length >= this.maxPerWindow) {
      this.hits.set(key, window);
      return false;
    }
    window.push(now);
    this.hits.set(key, window);
    return true;
  }
}
