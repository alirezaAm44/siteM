import type { Database } from "../db/client.js";
import { auditLogs } from "../db/schema/audit.js";

/**
 * Append-only audit writer (DATABASE_SCHEMA §9). Metadata is redacted here
 * (single choke point): keys matching password/token/secret/phone are
 * stripped so PII can never reach the audit table through this helper.
 * Callers must still avoid putting secrets in metadata.
 */

const SENSITIVE_KEY = /(password|token|secret|phone|otp|code)/i;

export interface AuditEntry {
  actorUserId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  campaignId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

export function redactMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!metadata) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (SENSITIVE_KEY.test(k)) continue;
    out[k] = v;
  }
  return out;
}

export async function writeAudit(db: Database, entry: AuditEntry): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: entry.actorUserId ?? null,
    action: entry.action,
    resource: entry.resource,
    resourceId: entry.resourceId ?? null,
    campaignId: entry.campaignId ?? null,
    metadataJson: redactMetadata(entry.metadata),
    ip: entry.ip ?? null,
  });
}
