import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./_shared.js";
import { campaigns } from "./campaigns.js";
import { users } from "./identity.js";
import { mediaAssets } from "./media.js";

/**
 * Finance (DATABASE_SCHEMA §4) — integrity first (ADR-0002/0009):
 * append-only corrections via financial_adjustments, no DELETE grants for
 * the app role in production (Phase 8), balances always computed in SQL.
 * Phase 1 creates tables + constraints only; behaviour lands in Phase 4.
 */

export const DONATION_TYPES = [
  "online",
  "bank_transfer",
  "cash",
  "organisation",
  "non_cash",
] as const;
export const DONATION_STATUSES = [
  "pending",
  "confirmed",
  "failed",
  "cancelled",
  "reversed",
] as const;

export const donations = pgTable(
  "donations",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("IRR"),
    donorFirstName: text("donor_first_name"),
    donorLastName: text("donor_last_name"),
    // Mandatory (FR-C1); normalised by Phase-4 service before insert.
    donorPhone: text("donor_phone").notNull(),
    type: text("type").notNull(),
    source: text("source").notNull().default("website"),
    status: text("status").notNull().default("pending"),
    paymentReference: text("payment_reference"),
    transactionId: text("transaction_id"),
    idempotencyKey: text("idempotency_key"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedById: uuid("confirmed_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    // Settlement tracking (FR-C6 filter): online-pending starts unsettled;
    // evidence-based manual entries start settled; future provider
    // reconciliation flips online rows when funds settle.
    settlementStatus: text("settlement_status").notNull().default("unsettled"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "donations_settlement_status_check",
      sql`${t.settlementStatus} IN ('unsettled','settled')`,
    ),
    check("donations_amount_positive", sql`${t.amountMinor} > 0`),
    check(
      "donations_type_check",
      sql`${t.type} IN ('online','bank_transfer','cash','organisation','non_cash')`,
    ),
    check("donations_source_check", sql`${t.source} IN ('website','manual')`),
    check(
      "donations_status_check",
      sql`${t.status} IN ('pending','confirmed','failed','cancelled','reversed')`,
    ),
    check("donations_currency_len", sql`length(${t.currency}) = 3`),
    check(
      "donations_phone_nonempty",
      sql`length(trim(${t.donorPhone})) > 0`,
    ),
    uniqueIndex("donations_transaction_id_unique")
      .on(t.transactionId)
      .where(sql`${t.transactionId} IS NOT NULL`),
    uniqueIndex("donations_idempotency_key_unique")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} IS NOT NULL`),
    index("donations_campaign_status_created_idx").on(
      t.campaignId,
      t.status,
      t.createdAt,
    ),
    index("donations_phone_idx").on(t.donorPhone),
    index("donations_created_at_idx").on(t.createdAt),
  ],
);

export const EXPENSE_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "rejected",
] as const;

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("IRR"),
    category: text("category").notNull(),
    description: text("description").notNull(),
    occurredOn: date("occurred_on").notNull(),
    status: text("status").notNull().default("draft"),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    approvedById: uuid("approved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvalNote: text("approval_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("expenses_amount_positive", sql`${t.amountMinor} > 0`),
    check(
      "expenses_status_check",
      sql`${t.status} IN ('draft','pending_approval','approved','rejected')`,
    ),
    check("expenses_currency_len", sql`length(${t.currency}) = 3`),
    index("expenses_campaign_status_idx").on(t.campaignId, t.status),
    index("expenses_created_by_idx").on(t.createdById),
  ],
);

/**
 * Append-only corrections. Effective amount = original + SUM(delta).
 * `reverses_id` links an adjustment to the adjustment it undoes.
 */
export const financialAdjustments = pgTable(
  "financial_adjustments",
  {
    id: id(),
    subjectType: text("subject_type").notNull(),
    subjectId: uuid("subject_id").notNull(),
    kind: text("kind").notNull(),
    deltaMinor: bigint("delta_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("IRR"),
    reason: text("reason").notNull(),
    reversesId: uuid("reverses_id").references(
      (): import("drizzle-orm/pg-core").AnyPgColumn => financialAdjustments.id,
      { onDelete: "restrict" },
    ),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "financial_adjustments_subject_type_check",
      sql`${t.subjectType} IN ('donation','expense')`,
    ),
    check(
      "financial_adjustments_kind_check",
      sql`${t.kind} IN ('reversal','adjustment')`,
    ),
    check(
      "financial_adjustments_reason_nonempty",
      sql`length(trim(${t.reason})) > 0`,
    ),
    index("financial_adjustments_subject_idx").on(t.subjectType, t.subjectId),
  ],
);

export const campaignDocuments = pgTable(
  "campaign_documents",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    // Must point at a storage_class='private' asset (enforced in Phase-4
    // service; the DB cannot join-check across tables portably).
    mediaPrivateId: uuid("media_private_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    kind: text("kind").notNull().default("other"),
    notes: text("notes"),
    uploadedById: uuid("uploaded_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "campaign_documents_kind_check",
      sql`${t.kind} IN ('donation_proof','expense_invoice','report_source','other')`,
    ),
    index("campaign_documents_campaign_idx").on(t.campaignId),
  ],
);

/** R1: schema + interface only (ADR-0006). No gateway is contacted. */
export const paymentAttempts = pgTable(
  "payment_attempts",
  {
    id: id(),
    donationId: uuid("donation_id").references(() => donations.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref"),
    idempotencyKey: text("idempotency_key").notNull(),
    state: text("state").notNull().default("initiated"),
    // Hash of the raw callback for forensics — never secrets/PII.
    rawCallbackHash: text("raw_callback_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "payment_attempts_state_check",
      sql`${t.state} IN ('initiated','callback_received','verified','failed')`,
    ),
    uniqueIndex("payment_attempts_idempotency_unique").on(t.idempotencyKey),
    index("payment_attempts_donation_idx").on(t.donationId),
  ],
);

export const savedFilters = pgTable(
  "saved_filters",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Shape validated by the Phase-4 service (zod) before insert.
    filterJson: jsonb("filter_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("saved_filters_user_name_unique").on(t.userId, t.name),
  ],
);
