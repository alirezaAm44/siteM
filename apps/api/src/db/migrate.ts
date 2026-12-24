/**
 * Migration CLI: `npm run db:migrate` (apps/api).
 * Applies ./drizzle migrations to DATABASE_URL. Explicit operational step —
 * the API server never migrates on boot (ARCHITECTURE.md §7), so a bad
 * migration cannot take the service down mid-deploy unnoticed.
 * Run from apps/api (migrationsFolder is relative to cwd) or set cwd via
 * the Docker `migrate` service (see docker-compose.yml).
 */
import { loadConfig } from "../config/env.js";
import { runMigrations } from "./client.js";

const config = loadConfig();
await runMigrations(config.DATABASE_URL);
console.log("migrations applied");
process.exit(0);
