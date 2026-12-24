import * as argon2 from "argon2";
import { eq } from "drizzle-orm";
import type { Database } from "./client.js";
import { users } from "./schema/identity.js";

/**
 * Seed core (driver-agnostic so it is integration-testable on PGlite).
 * Phase 1 seeds exactly one thing: the break-glass super-admin, from
 * env-supplied credentials. No demo donors/campaigns are ever seeded
 * (TESTING.md §3). Idempotent: re-running never duplicates or overwrites
 * an existing account's password.
 *
 * Argon2id parameters follow the OWASP cheat sheet baseline
 * (memory 19 MiB, iterations 2, parallelism 1) — Phase 2 auth reuses them.
 */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export interface SeedOptions {
  email: string;
  password: string;
  displayName: string;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function seedSuperAdmin(
  db: Database,
  opts: SeedOptions,
): Promise<{ created: boolean; userId: string }> {
  const email = opts.email.trim().toLowerCase();
  if (!email.includes("@")) throw new Error("seed: invalid email");
  if (opts.password.length < 12) {
    throw new Error("seed: password must be at least 12 characters");
  }

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const found = existing[0];
  if (found) return { created: false, userId: found.id };

  const passwordHash = await hashPassword(opts.password);
  const [row] = await db
    .insert(users)
    .values({
      email,
      displayName: opts.displayName || "Super Administrator",
      passwordHash,
      isSuperAdmin: true,
      isActive: true,
    })
    .returning({ id: users.id });

  if (!row) throw new Error("seed: insert returned no row");
  return { created: true, userId: row.id };
}
