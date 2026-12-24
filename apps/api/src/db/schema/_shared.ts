import { timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Shared column helpers. Every table uses uuid PKs and timestamptz
 * created_at/updated_at (docs/DATABASE_SCHEMA.md §10). Money is always
 * bigint minor units + char(3) currency — never float, never a stored
 * mutable balance (ADR-0002).
 */

export const id = () => uuid("id").primaryKey().defaultRandom();

export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
