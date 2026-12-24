import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as schema from "./schema/index.js";

/**
 * PostgreSQL access (Phase 1). The Pool is the only DB connection factory;
 * domain modules (later phases) receive the Drizzle instance, never raw
 * connection strings. `pingDb` backs GET /health/ready.
 */

export type Database = NodePgDatabase<typeof schema>;

export interface DbHandle {
  db: Database;
  pool: Pool;
  pingDb: () => Promise<void>;
  close: () => Promise<void>;
}

export function createDb(databaseUrl: string): DbHandle {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });

  const pingDb = async (): Promise<void> => {
    await db.execute(sql`select 1`);
  };

  const close = async (): Promise<void> => {
    await pool.end();
  };

  return { db, pool, pingDb, close };
}

/** Run migrations from DATABASE_URL. Explicit command — never on boot. */
export async function runMigrations(databaseUrl: string): Promise<void> {
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const handle = createDb(databaseUrl);
  try {
    // Resolve relative to this module so it works from any cwd
    // (tsx dev: src/db -> apps/api/drizzle; compiled: dist/db -> apps/api/drizzle).
    const migrationsFolder = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "..",
      "drizzle",
    );
    await migrate(handle.db, { migrationsFolder });
  } finally {
    await handle.close();
  }
}
