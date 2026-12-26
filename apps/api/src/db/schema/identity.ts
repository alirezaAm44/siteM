import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./_shared.js";

/**
 * Identity & permissions (DATABASE_SCHEMA §2, PERMISSIONS.md).
 * `is_super_admin` is the only built-in privilege (ADR-0004);
 * everything else is a permission_grants row. Phase 1 creates the
 * tables only — auth endpoints arrive in Phase 2.
 */

export const users = pgTable(
  "users",
  {
    id: id(),
    // Stored lower-cased by the Phase-2 auth service; unique at DB level.
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    // Argon2id hash (Phase 2/seed). Never plaintext, never logged.
    passwordHash: text("password_hash").notNull(),
    isSuperAdmin: boolean("is_super_admin").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    // TOTP secret, encrypted at rest in Phase 2 (nullable until enrolled).
    mfaSecretEnc: text("mfa_secret_enc"),
    mfaEnabledAt: timestamp("mfa_enabled_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(t.email),
    check("users_failed_login_count_nonneg", sql`${t.failedLoginCount} >= 0`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Only a hash of the opaque cookie token is stored (ADR-0003).
    tokenHash: text("token_hash").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_unique").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const passwordResets = pgTable(
  "password_resets",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("password_resets_token_hash_unique").on(t.tokenHash),
    index("password_resets_user_id_idx").on(t.userId),
  ],
);

/**
 * The entire authorisation model: (user, resource, action, scope).
 * Two partial unique indexes (global rows have scope_id NULL, which a
 * plain UNIQUE would treat as distinct) guarantee one row per grant.
 */
export const permissionGrants = pgTable(
  "permission_grants",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    resource: text("resource").notNull(),
    action: text("action").notNull(),
    scopeType: text("scope_type").notNull(),
    scopeId: uuid("scope_id"),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "permission_grants_scope_type_check",
      sql`${t.scopeType} IN ('global','category','series','campaign')`,
    ),
    check(
      "permission_grants_scope_id_rule",
      sql`(${t.scopeType} = 'global' AND ${t.scopeId} IS NULL) OR (${t.scopeType} <> 'global' AND ${t.scopeId} IS NOT NULL)`,
    ),
    uniqueIndex("permission_grants_global_unique")
      .on(t.userId, t.resource, t.action, t.scopeType)
      .where(sql`${t.scopeId} IS NULL`),
    uniqueIndex("permission_grants_scoped_unique")
      .on(t.userId, t.resource, t.action, t.scopeType, t.scopeId)
      .where(sql`${t.scopeId} IS NOT NULL`),
    index("permission_grants_user_idx").on(t.userId),
    index("permission_grants_scope_idx").on(t.scopeType, t.scopeId),
  ],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    email: text("email").notNull(),
    ip: text("ip"),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_email_created_idx").on(t.email, t.createdAt)],
);

/**
 * MFA recovery codes (Phase 2): only SHA-256 hashes stored, single-use.
 * Plaintext codes are shown to the user exactly once at enrolment.
 */
export const mfaRecoveryCodes = pgTable(
  "mfa_recovery_codes",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("mfa_recovery_codes_hash_unique").on(t.codeHash),
    index("mfa_recovery_codes_user_idx").on(t.userId),
  ],
);
