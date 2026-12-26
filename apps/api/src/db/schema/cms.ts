import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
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
 * CMS content (DATABASE_SCHEMA §5): news, pages, slider, public reports,
 * settings. Content uses status-based trash (never app-level DELETE).
 * Public queries (Phase 5/6) see only published rows inside their window.
 */

export const CONTENT_STATUSES = [
  "draft",
  "scheduled",
  "published",
  "archived",
  "trashed",
] as const;

export const newsArticles = pgTable(
  "news_articles",
  {
    id: id(),
    slug: text("slug").notNull(),
    featuredMediaId: uuid("featured_media_id").references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    status: text("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    trashedAt: timestamp("trashed_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedById: uuid("updated_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("news_articles_slug_unique").on(t.slug),
    check(
      "news_articles_status_check",
      sql`${t.status} IN ('draft','scheduled','published','archived','trashed')`,
    ),
    index("news_articles_status_published_idx").on(t.status, t.publishedAt),
  ],
);

export const newsTranslations = pgTable(
  "news_translations",
  {
    articleId: uuid("article_id")
      .notNull()
      .references(() => newsArticles.id, { onDelete: "restrict" }),
    locale: text("locale").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    bodyHtml: text("body_html"),
    translationStatus: text("translation_status").notNull().default("source"),
    isManualLocked: boolean("is_manual_locked").notNull().default(false),
    sourceHash: text("source_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.articleId, t.locale] }),
    check("news_translations_locale_check", sql`${t.locale} IN ('fa','ar','en')`),
    check(
      "news_translations_status_check",
      sql`${t.translationStatus} IN ('source','machine','machine_reviewed','manual','stale')`,
    ),
  ],
);

export const pages = pgTable(
  "pages",
  {
    id: id(),
    // e.g. 'about', 'contact' — rows, editable in CMS (FR-D2).
    slug: text("slug").notNull(),
    kind: text("kind").notNull().default("general"),
    status: text("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    trashedAt: timestamp("trashed_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedById: uuid("updated_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("pages_slug_unique").on(t.slug),
    check(
      "pages_status_check",
      sql`${t.status} IN ('draft','scheduled','published','archived','trashed')`,
    ),
  ],
);

export const pageTranslations = pgTable(
  "page_translations",
  {
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "restrict" }),
    locale: text("locale").notNull(),
    title: text("title").notNull(),
    bodyHtml: text("body_html"),
    translationStatus: text("translation_status").notNull().default("source"),
    isManualLocked: boolean("is_manual_locked").notNull().default(false),
    sourceHash: text("source_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.pageId, t.locale] }),
    check("page_translations_locale_check", sql`${t.locale} IN ('fa','ar','en')`),
    check(
      "page_translations_status_check",
      sql`${t.translationStatus} IN ('source','machine','machine_reviewed','manual','stale')`,
    ),
  ],
);

export const sliderItems = pgTable(
  "slider_items",
  {
    id: id(),
    newsArticleId: uuid("news_article_id")
      .notNull()
      .references(() => newsArticles.id, { onDelete: "restrict" }),
    sortOrder: integer("sort_order").notNull().default(0),
    summaryOverride: text("summary_override"),
    isEnabled: boolean("is_enabled").notNull().default(true),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "slider_items_window_order",
      sql`${t.endsAt} IS NULL OR ${t.startsAt} IS NULL OR ${t.endsAt} > ${t.startsAt}`,
    ),
    uniqueIndex("slider_items_article_unique").on(t.newsArticleId),
    index("slider_items_enabled_sort_idx").on(t.isEnabled, t.sortOrder),
  ],
);

/** Three-level reporting, DB expression (DATABASE_SCHEMA §6): only `published` is public. */
export const PUBLIC_REPORT_STATUSES = [
  "draft",
  "pending_approval",
  "published",
  "rejected",
] as const;

export const publicReports = pgTable(
  "public_reports",
  {
    id: id(),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "set null",
    }),
    cardMediaId: uuid("card_media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("draft"),
    approvalNote: text("approval_note"),
    preparedById: uuid("prepared_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedById: uuid("approved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "public_reports_status_check",
      sql`${t.status} IN ('draft','pending_approval','published','rejected')`,
    ),
    check(
      "public_reports_published_requires_approval",
      sql`${t.status} <> 'published' OR (${t.approvedById} IS NOT NULL AND ${t.publishedAt} IS NOT NULL)`,
    ),
    index("public_reports_status_idx").on(t.status),
    index("public_reports_campaign_idx").on(t.campaignId),
  ],
);

export const reportTranslations = pgTable(
  "report_translations",
  {
    reportId: uuid("report_id")
      .notNull()
      .references(() => publicReports.id, { onDelete: "restrict" }),
    locale: text("locale").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    bodyHtml: text("body_html"),
    translationStatus: text("translation_status").notNull().default("source"),
    isManualLocked: boolean("is_manual_locked").notNull().default(false),
    sourceHash: text("source_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.reportId, t.locale] }),
    check("report_translations_locale_check", sql`${t.locale} IN ('fa','ar','en')`),
    check(
      "report_translations_status_check",
      sql`${t.translationStatus} IN ('source','machine','machine_reviewed','manual','stale')`,
    ),
  ],
);

export const settings = pgTable(
  "settings",
  {
    key: text("key").primaryKey(),
    valueJson: jsonb("value_json").$type<unknown>().notNull().default(sql`'{}'::jsonb`),
    updatedById: uuid("updated_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [],
);

/** Contact-form messages (Phase 5): public submissions, admin-read. */
export const contactMessages = pgTable(
  "contact_messages",
  {
    id: id(),
    name: text("name").notNull(),
    contact: text("contact").notNull(),
    subject: text("subject"),
    message: text("message").notNull(),
    status: text("status").notNull().default("new"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("contact_messages_status_check", sql`${t.status} IN ('new','read','archived')`),
    index("contact_messages_status_created_idx").on(t.status, t.createdAt),
  ],
);
