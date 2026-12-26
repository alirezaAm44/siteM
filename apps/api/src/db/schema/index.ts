/**
 * Drizzle schema entrypoint — all tables (Phase 0 DATABASE_SCHEMA.md,
 * implemented Phase 1; see ADR-0012 for the Prisma->Drizzle decision).
 * Domain files: identity, media, campaigns, finance, cms, audit.
 */
export * from "./identity.js";
export * from "./media.js";
export * from "./campaigns.js";
export * from "./finance.js";
export * from "./cms.js";
export * from "./audit.js";
