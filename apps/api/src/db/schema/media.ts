import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id } from "./_shared.js";
import { users } from "./identity.js";

/**
 * Media assets (DATABASE_SCHEMA §8). `storage_class` splits public web-served
 * files from private financial documents (ADR-0005): private bytes are never
 * reachable by URL, only via an authorised API download (Phase 4/5).
 */

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: id(),
    storageClass: text("storage_class").notNull(),
    relativePath: text("relative_path").notNull(),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    altText: text("alt_text"),
    checksumSha256: text("checksum_sha256"),
    uploadedById: uuid("uploaded_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "media_assets_storage_class_check",
      sql`${t.storageClass} IN ('public','private')`,
    ),
    check("media_assets_size_nonneg", sql`${t.sizeBytes} >= 0`),
    uniqueIndex("media_assets_relative_path_unique").on(t.relativePath),
    index("media_assets_storage_class_idx").on(t.storageClass),
  ],
);

export const mediaVariants = pgTable(
  "media_variants",
  {
    id: id(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    variant: text("variant").notNull(),
    relativePath: text("relative_path").notNull(),
    width: integer("width"),
    height: integer("height"),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "media_variants_variant_check",
      sql`${t.variant} IN ('thumb','card','hero','original')`,
    ),
    uniqueIndex("media_variants_asset_variant_unique").on(t.assetId, t.variant),
  ],
);
