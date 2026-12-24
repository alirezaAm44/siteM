import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./_shared.js";
import { mediaAssets } from "./media.js";

/**
 * Campaigns (DATABASE_SCHEMA §3): dynamic categories, series, campaigns and
 * per-locale translations with the manual-lock rule (ADR-0007). Public
 * collected/progress figures are computed from confirmed donations in
 * Phase 3 queries — there is intentionally no writable counter column.
 */

export const CAMPAIGN_STATUSES = [
  "draft",
  "active",
  "paused",
  "completed",
  "archived",
] as const;

export const campaignCategories = pgTable(
  "campaign_categories",
  {
    id: id(),
    slug: text("slug").notNull(),
    iconMediaId: uuid("icon_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    imageMediaId: uuid("image_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("campaign_categories_slug_unique").on(t.slug)],
);

export const CATEGORY_TRANSLATION_STATUSES = [
  "source",
  "machine",
  "machine_reviewed",
  "manual",
  "stale",
] as const;

export const categoryTranslations = pgTable(
  "category_translations",
  {
    categoryId: uuid("category_id")
      .notNull()
      .references(() => campaignCategories.id, { onDelete: "restrict" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    translationStatus: text("translation_status").notNull().default("source"),
    // Machine translation may write only when this is false (ADR-0007).
    isManualLocked: boolean("is_manual_locked").notNull().default(false),
    sourceHash: text("source_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.categoryId, t.locale] }),
    check("category_translations_locale_check", sql`${t.locale} IN ('fa','ar','en')`),
    check(
      "category_translations_status_check",
      sql`${t.translationStatus} IN ('source','machine','machine_reviewed','manual','stale')`,
    ),
  ],
);

export const campaignSeries = pgTable(
  "campaign_series",
  {
    id: id(),
    slug: text("slug").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("campaign_series_slug_unique").on(t.slug)],
);

export const seriesTranslations = pgTable(
  "series_translations",
  {
    seriesId: uuid("series_id")
      .notNull()
      .references(() => campaignSeries.id, { onDelete: "restrict" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    translationStatus: text("translation_status").notNull().default("source"),
    isManualLocked: boolean("is_manual_locked").notNull().default(false),
    sourceHash: text("source_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.seriesId, t.locale] }),
    check("series_translations_locale_check", sql`${t.locale} IN ('fa','ar','en')`),
    check(
      "series_translations_status_check",
      sql`${t.translationStatus} IN ('source','machine','machine_reviewed','manual','stale')`,
    ),
  ],
);

export const campaigns = pgTable(
  "campaigns",
  {
    id: id(),
    slug: text("slug").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => campaignCategories.id, { onDelete: "restrict" }),
    seriesId: uuid("series_id").references(() => campaignSeries.id, {
      onDelete: "restrict",
    }),
    featuredMediaId: uuid("featured_media_id").references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    targetMinor: bigint("target_minor", { mode: "bigint" }).notNull(), // no DB default: drizzle-kit cannot serialise bigint defaults; Phase-3 service always supplies a value
    currency: char("currency", { length: 3 }).notNull().default("IRR"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    status: text("status").notNull().default("draft"),
    // Internal only — never selected by public queries (Phase 3).
    internalNotes: text("internal_notes"),
    locationText: text("location_text"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("campaigns_slug_unique").on(t.slug),
    check(
      "campaigns_status_check",
      sql`${t.status} IN ('draft','active','paused','completed','archived')`,
    ),
    check("campaigns_target_nonneg", sql`${t.targetMinor} >= 0`),
    check(
      "campaigns_dates_order",
      sql`${t.endsAt} IS NULL OR ${t.startsAt} IS NULL OR ${t.endsAt} > ${t.startsAt}`,
    ),
    check("campaigns_currency_len", sql`length(${t.currency}) = 3`),
    index("campaigns_status_category_sort_idx").on(
      t.status,
      t.categoryId,
      t.sortOrder,
    ),
    index("campaigns_series_idx").on(t.seriesId),
  ],
);

export const campaignTranslations = pgTable(
  "campaign_translations",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    locale: text("locale").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    // Sanitised HTML only — sanitisation enforced on write (Phase 3/5).
    descriptionHtml: text("description_html"),
    translationStatus: text("translation_status").notNull().default("source"),
    isManualLocked: boolean("is_manual_locked").notNull().default(false),
    sourceHash: text("source_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.locale] }),
    check("campaign_translations_locale_check", sql`${t.locale} IN ('fa','ar','en')`),
    check(
      "campaign_translations_status_check",
      sql`${t.translationStatus} IN ('source','machine','machine_reviewed','manual','stale')`,
    ),
    index("campaign_translations_locale_idx").on(t.locale),
  ],
);

export const campaignMedia = pgTable(
  "campaign_media",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    kind: text("kind").notNull().default("gallery"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check("campaign_media_kind_check", sql`${t.kind} IN ('gallery','featured')`),
    uniqueIndex("campaign_media_unique").on(t.campaignId, t.mediaId, t.kind),
    index("campaign_media_campaign_sort_idx").on(t.campaignId, t.sortOrder),
  ],
);
