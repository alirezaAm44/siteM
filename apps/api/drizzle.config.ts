import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit config (run from apps/api: `npm run db:generate`).
 * Migrations are plain SQL in ./drizzle and are reviewed in git;
 * they are applied by src/db/migrate.ts against PostgreSQL 16.
 */
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://miandar:CHANGE_ME@localhost:5432/miandar",
  },
  verbose: true,
  strict: false,
});
