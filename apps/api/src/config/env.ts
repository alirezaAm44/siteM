import { z } from "zod";

/**
 * Environment configuration — validated fail-fast at boot (Phase 1).
 * SECURITY.md §8: error messages list missing/invalid variable NAMES only,
 * never values, so a boot failure cannot leak secrets into logs.
 */

const boolFromString = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (v === undefined) return false;
    if (v === "true") return true;
    if (v === "false") return false;
    ctx.addIssue({
      code: "custom",
      message: 'expected "true" or "false"',
    });
    return z.NEVER;
  });

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT_API: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .refine(
      (v) => v.startsWith("postgres://") || v.startsWith("postgresql://"),
      "must be a postgresql:// URL",
    ),
  REDIS_URL: z.string().url().optional(),
  // Required from Phase 1 so Phase 2 session signing never ships unconfigured.
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters"),
  COOKIE_SECURE: boolFromString.default(false),
  MEDIA_ROOT_PUBLIC: z.string().default("/data/media-public"),
  MEDIA_ROOT_PRIVATE: z.string().default("/data/media-private"),
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:3000"),
  PAYMENTS_ENABLED: boolFromString.default(false),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  // Machine translation (Phase 3 interface; provider chosen later — OQ-03).
  MT_PROVIDER: z.string().optional(),
  MT_API_KEY: z.string().optional(),
  // Seed-only (src/db/seed-cli.ts); deliberately not required for normal boot.
  SEED_SUPER_ADMIN_EMAIL: z.string().email().optional(),
  SEED_SUPER_ADMIN_PASSWORD: z.string().optional(),
  SEED_SUPER_ADMIN_NAME: z.string().optional(),
  ALLOW_PROD_SEED: boolFromString.default(false),
});

export type AppConfig = z.infer<typeof envSchema>;

export class ConfigError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`Invalid configuration: ${issues.join("; ")}`);
    this.name = "ConfigError";
    this.issues = issues;
  }
}

/**
 * Parse + validate env. Exposed with an injectable source for tests.
 * Throws ConfigError naming variables only (never values).
 */
export function loadConfig(
  source: Record<string, string | undefined> = process.env,
): AppConfig {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => {
      const name = i.path.join(".") || "(root)";
      return `${name}: ${i.message}`;
    });
    throw new ConfigError(issues);
  }
  return result.data;
}
