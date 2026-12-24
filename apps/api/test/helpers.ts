import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/server.js";
import { loadConfig, type AppConfig } from "../src/config/env.js";
import { LoginThrottle } from "../src/identity/throttle.js";
import type { Database } from "../src/db/client.js";
import * as schema from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashPassword } from "../src/identity/passwords.js";

export const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../drizzle", import.meta.url),
);

export function testConfig(): AppConfig {
  return loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: "postgresql://test:test@localhost:5432/miandar_test",
    SESSION_SECRET: "test-secret-for-phase2-suite-at-least-32c",
    COOKIE_SECURE: "false",
  });
}

/** drizzle-orm/pglite execute() returns QueryResult ({rows}); normalise. */
export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return (result as { rows: T[] }).rows;
}

export interface TestApp {
  app: FastifyInstance;
  db: Database;
  rawDb: PgliteDatabase<typeof schema>;
  client: PGlite;
  capturedResets: Array<{ email: string; token: string }>;
  close: () => Promise<void>;
}

export async function makeTestApp(): Promise<TestApp> {
  const client = new PGlite();
  const rawDb = drizzle(client, { schema });
  await migrate(rawDb, { migrationsFolder: MIGRATIONS_FOLDER });
  const db = rawDb as unknown as Database;
  const capturedResets: Array<{ email: string; token: string }> = [];
  const mediaBase = mkdtempSync(path.join(tmpdir(), "miandar-test-media-"));
  const config: AppConfig = {
    ...testConfig(),
    MEDIA_ROOT_PUBLIC: path.join(mediaBase, "public"),
    MEDIA_ROOT_PRIVATE: path.join(mediaBase, "private"),
  };
  const app = buildApp({
    logger: false,
    config,
    db,
    pingDb: async () => undefined,
    throttle: new LoginThrottle(),
    mailer: async (email, token) => {
      capturedResets.push({ email, token });
    },
  });
  await app.ready();
  return {
    app,
    db,
    rawDb,
    client,
    capturedResets,
    close: async () => {
      await app.close();
      await client.close();
    },
  };
}

export async function insertUser(
  t: TestApp,
  opts: {
    email: string;
    password?: string;
    displayName?: string;
    isSuperAdmin?: boolean;
    isActive?: boolean;
  },
): Promise<{ id: string; email: string }> {
  const [row] = await t.db
    .insert(schema.users)
    .values({
      email: opts.email.toLowerCase(),
      displayName: opts.displayName ?? opts.email,
      passwordHash: await hashPassword(opts.password ?? "test-password-123"),
      isSuperAdmin: opts.isSuperAdmin ?? false,
      isActive: opts.isActive ?? true,
    })
    .returning({ id: schema.users.id, email: schema.users.email });
  return row!;
}

export async function insertGrant(
  t: TestApp,
  userId: string,
  g: { resource: string; action: string; scopeType: string; scopeId?: string | null },
): Promise<void> {
  await t.db.insert(schema.permissionGrants).values({
    userId,
    resource: g.resource,
    action: g.action,
    scopeType: g.scopeType,
    scopeId: g.scopeId ?? null,
  });
}

/** Parse a Fastify inject response's set-cookie headers into a Cookie header. */
export function cookieHeaderFrom(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : raw ? [raw as string] : [];
  return list
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

export function csrfFromCookies(cookieHeader: string): string {
  const match = cookieHeader.match(/mk_csrf=([^;]+)/);
  return match?.[1] ?? "";
}

export interface LoggedIn {
  cookie: string;
  csrfToken: string;
  userId: string;
}

export async function loginViaHttp(
  t: TestApp,
  email: string,
  password = "test-password-123",
): Promise<LoggedIn> {
  const res = await t.app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { email, password },
  });
  if (res.statusCode !== 200) {
    throw new Error(`login failed for ${email}: ${res.statusCode} ${res.payload}`);
  }
  const body = res.json() as { user?: { id: string } };
  if (!body.user) throw new Error(`login for ${email} did not return a user (MFA?)`);
  const cookie = cookieHeaderFrom(res);
  return { cookie, csrfToken: csrfFromCookies(cookie), userId: body.user.id };
}

export async function authHeaders(s: LoggedIn): Promise<Record<string, string>> {
  return { cookie: s.cookie, "x-csrf-token": s.csrfToken };
}

/** Create category+2 campaigns (A,B) + translations for permission tests. */
export async function insertCampaignFixture(
  t: TestApp,
  slugPrefix = "perm",
): Promise<{
  categoryId: string;
  campaignA: string;
  campaignB: string;
}> {
  const [cat] = await t.db
    .insert(schema.campaignCategories)
    .values({ slug: `${slugPrefix}-cat` })
    .returning({ id: schema.campaignCategories.id });
  const mkCampaign = async (slug: string) => {
    const [c] = await t.db
      .insert(schema.campaigns)
      .values({
        slug: `${slugPrefix}-${slug}`,
        categoryId: cat!.id,
        targetMinor: 1000000n,
        status: "active",
      })
      .returning({ id: schema.campaigns.id });
    await t.db.insert(schema.campaignTranslations).values({
      campaignId: c!.id,
      locale: "fa",
      title: slug,
    });
    return c!.id;
  };
  const campaignA = await mkCampaign("a");
  const campaignB = await mkCampaign("b");
  return { categoryId: cat!.id, campaignA, campaignB };
}

export { eq };
