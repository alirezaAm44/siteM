/**
 * Seed CLI: `npm run db:seed` (apps/api).
 * Env-guarded (DATABASE_SCHEMA/PHASE_1): requires
 * SEED_SUPER_ADMIN_EMAIL + SEED_SUPER_ADMIN_PASSWORD (>=12 chars);
 * refuses NODE_ENV=production unless ALLOW_PROD_SEED=true.
 * The password is never logged.
 */
import { loadConfig } from "../config/env.js";
import { createDb } from "./client.js";
import { seedSuperAdmin } from "./seed.js";

const config = loadConfig();

if (config.NODE_ENV === "production" && !config.ALLOW_PROD_SEED) {
  console.error(
    "seed refused in production (set ALLOW_PROD_SEED=true to override)",
  );
  process.exit(1);
}

if (!config.SEED_SUPER_ADMIN_EMAIL || !config.SEED_SUPER_ADMIN_PASSWORD) {
  console.error(
    "seed requires SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD",
  );
  process.exit(1);
}

const handle = createDb(config.DATABASE_URL);
try {
  const result = await seedSuperAdmin(handle.db, {
    email: config.SEED_SUPER_ADMIN_EMAIL,
    password: config.SEED_SUPER_ADMIN_PASSWORD,
    displayName: config.SEED_SUPER_ADMIN_NAME ?? "Super Administrator",
  });
  console.log(
    result.created
      ? `super-admin created (${result.userId}) — store credentials securely, remove SEED_* from env`
      : `super-admin already exists (${result.userId}) — no change made`,
  );
} finally {
  await handle.close();
}
process.exit(0);
