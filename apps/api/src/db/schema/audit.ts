import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id } from "./_shared.js";
import { campaigns } from "./campaigns.js";
import { users } from "./identity.js";

/**
 * Append-only audit log (DATABASE_SCHEMA §9). The production app role gets
 * INSERT+SELECT only (Phase 8 hardening); metadata passes the PII redactor
 * before insert (SECURITY.md §8). `campaign_id` is denormalised so scoped
 * audit queries never need a join through the mutated row.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    // null actor = system (scheduler/seed)
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    resource: text("resource").notNull(),
    resourceId: uuid("resource_id"),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "set null",
    }),
    metadataJson: jsonb("metadata_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_actor_created_idx").on(t.actorUserId, t.createdAt),
    index("audit_logs_campaign_created_idx").on(t.campaignId, t.createdAt),
    index("audit_logs_resource_idx").on(t.resource, t.resourceId),
    index("audit_logs_created_at_idx").on(t.createdAt),
  ],
);
