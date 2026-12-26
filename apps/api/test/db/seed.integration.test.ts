import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import * as argon2 from "argon2";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { seedSuperAdmin } from "../../src/db/seed.js";
import type { Database } from "../../src/db/client.js";

/**
 * Seed integration test (Phase 1): env-guarded super-admin bootstrap core,
 * executed against a freshly migrated PGlite database. Verifies Argon2id
 * hashing, super-admin flag, idempotency, and weak-password refusal.
 * (The CLI wrapper's production guard is in src/db/seed-cli.ts.)
 */

const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../drizzle", import.meta.url));


/** drizzle-orm/pglite execute() returns a QueryResult ({rows,...}), unlike the node-postgres driver shape. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return (result as { rows: T[] }).rows;
}

let client: PGlite;
let db: ReturnType<typeof drizzle>;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle(client);
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
}, 120_000);

afterAll(async () => {
  await client.close();
});

describe("seedSuperAdmin", () => {
  it("creates a super-admin with a verifiable Argon2id hash", async () => {
    const result = await seedSuperAdmin(db as unknown as Database, {
      email: "Root@Test.local",
      password: "correct horse battery staple",
      displayName: "Super Administrator",
    });
    expect(result.created).toBe(true);

    const [row] = rowsOf<{ email: string; is_super_admin: boolean; password_hash: string }>(await db.execute(sql`
      select email, is_super_admin, password_hash from users where id = ${result.userId}`));
    expect(row.email).toBe("root@test.local"); // normalised
    expect(row.is_super_admin).toBe(true);
    expect(row.password_hash).not.toContain("correct horse");
    expect(await argon2.verify(row.password_hash, "correct horse battery staple")).toBe(true);
    expect(await argon2.verify(row.password_hash, "wrong password")).toBe(false);
  });

  it("is idempotent: a second run changes nothing", async () => {
    const again = await seedSuperAdmin(db as unknown as Database, {
      email: "root@test.local",
      password: "a totally different password",
      displayName: "Super Administrator",
    });
    expect(again.created).toBe(false);
    const rows = await db.execute(sql`select count(*)::int as n from users`);
    expect(rowsOf<{ n: number }>(rows)[0]?.n).toBe(1);
  });

  it("refuses weak passwords (< 12 chars)", async () => {
    await expect(
      seedSuperAdmin(db as unknown as Database, {
        email: "weak@test.local",
        password: "short",
        displayName: "Weak",
      }),
    ).rejects.toThrow(/12/);
  });
});
