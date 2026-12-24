import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";

/**
 * Phase-1 database integration tests.
 * Runs the *generated migration SQL* (apps/api/drizzle) against a fresh,
 * empty PostgreSQL (PGlite = PostgreSQL compiled to WASM — the same SQL
 * that `docker compose` PostgreSQL 16 executes in dev/prod; see
 * PHASE_1_REPORT §E for the Docker caveat). Asserts the Phase-0 schema
 * invariants at the database level: FK RESTRICT on finance relations,
 * unique slugs, money>0 checks, permission-grant partial uniques,
 * publication-requires-approval check, partial-unique transaction ids.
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

async function insertCategory(slug = "family-support"): Promise<string> {
  const [row] = rowsOf<{ id: string }>(await db.execute(
    sql`insert into campaign_categories (slug) values (${slug}) returning id`,
  ));
  return row!.id;
}

async function insertCampaign(categoryId: string, slug = "c-1"): Promise<string> {
  const [row] = rowsOf<{ id: string }>(await db.execute(
    sql`insert into campaigns (slug, category_id, target_minor) values (${slug}, ${categoryId}, ${1000000}) returning id`,
  ));
  return row!.id;
}

describe("migrations apply cleanly to an empty database", () => {
  it("creates all 30 application tables (29 Phase-1 + mfa_recovery_codes Phase-2)", async () => {
    const rows = await db.execute(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' order by table_name`);
    const names = rowsOf<{ table_name: string }>(rows).map((r) => r.table_name);
    expect(names).toHaveLength(31);
    for (const expected of [
      "users", "sessions", "password_resets", "permission_grants", "login_attempts", "mfa_recovery_codes",
      "media_assets", "media_variants",
      "campaign_categories", "category_translations", "campaign_series",
      "series_translations", "campaigns", "campaign_translations", "campaign_media",
      "donations", "expenses", "financial_adjustments", "campaign_documents",
      "payment_attempts", "saved_filters",
      "news_articles", "news_translations", "pages", "page_translations",
      "slider_items", "public_reports", "report_translations", "settings",
      "audit_logs", "contact_messages",
    ]) {
      expect(names).toContain(expected);
    }
  });
});

describe("database integrity invariants", () => {
  it("unique slug on categories", async () => {
    await insertCategory("dup-slug");
    await expect(insertCategory("dup-slug")).rejects.toThrow();
  });

  it("FK RESTRICT: a campaign with donations cannot be deleted", async () => {
    const cat = await insertCategory("restrict-cat");
    const campaignId = await insertCampaign(cat, "restrict-campaign");
    await db.execute(sql`
      insert into donations (campaign_id, amount_minor, donor_phone, type, status)
      values (${campaignId}, 5000, '09120000000', 'cash', 'confirmed')`);
    await expect(
      db.execute(sql`delete from campaigns where id = ${campaignId}`),
    ).rejects.toThrow();
  });

  it("money check: zero/negative donation amounts are rejected", async () => {
    const cat = await insertCategory("money-cat");
    const campaignId = await insertCampaign(cat, "money-campaign");
    await expect(
      db.execute(sql`
        insert into donations (campaign_id, amount_minor, donor_phone, type)
        values (${campaignId}, 0, '09120000001', 'cash')`),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`
        insert into donations (campaign_id, amount_minor, donor_phone, type)
        values (${campaignId}, -100, '09120000001', 'cash')`),
    ).rejects.toThrow();
  });

  it("partial unique: duplicate transaction_id rejected, NULLs allowed", async () => {
    const cat = await insertCategory("txn-cat");
    const campaignId = await insertCampaign(cat, "txn-campaign");
    const insertTxn = (txn: string | null) =>
      db.execute(sql`
        insert into donations (campaign_id, amount_minor, donor_phone, type, transaction_id)
        values (${campaignId}, 100, '09120000002', 'online', ${txn})`);
    await insertTxn("TXN-1");
    await expect(insertTxn("TXN-1")).rejects.toThrow();
    await insertTxn(null);
    await insertTxn(null); // second NULL must succeed
  });

  it("permission grants: global duplicate rejected; scope rule enforced", async () => {
    const [user] = rowsOf<{ id: string }>(await db.execute(sql`
      insert into users (email, display_name, password_hash) values ('grant@test.local','Grant Test','x') returning id`));
    const userId = user!.id;
    const insertGrant = (
      scopeType: string,
      scopeId: string | null,
    ) =>
      db.execute(sql`
        insert into permission_grants (user_id, resource, action, scope_type, scope_id)
        values (${userId}, 'donations', 'read', ${scopeType}, ${scopeId})`);

    await insertGrant("global", null);
    await expect(insertGrant("global", null)).rejects.toThrow();
    // global WITH a scope_id violates the check; scoped WITHOUT one too
    const someUuid = "11111111-1111-1111-1111-111111111111";
    await expect(insertGrant("global", someUuid)).rejects.toThrow();
    await expect(insertGrant("campaign", null)).rejects.toThrow();
    await insertGrant("campaign", someUuid); // valid scoped grant
    await expect(insertGrant("campaign", someUuid)).rejects.toThrow();
  });

  it("public_reports: published requires approver + published_at", async () => {
    await expect(
      db.execute(sql`insert into public_reports (status) values ('published')`),
    ).rejects.toThrow();
    await db.execute(sql`insert into public_reports (status) values ('draft')`);
  });

  it("translations: composite PK and locale check", async () => {
    const cat = await insertCategory("i18n-cat");
    await db.execute(sql`
      insert into category_translations (category_id, locale, name) values (${cat}, 'fa', 'نام')`);
    await expect(
      db.execute(sql`
        insert into category_translations (category_id, locale, name) values (${cat}, 'fa', 'دیگر')`),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`
        insert into category_translations (category_id, locale, name) values (${cat}, 'de', 'Name')`),
    ).rejects.toThrow();
  });

  it("financial_adjustments: self-FK reverses_id must exist", async () => {
    const [user] = rowsOf<{ id: string }>(await db.execute(sql`
      insert into users (email, display_name, password_hash) values ('adj@test.local','Adj','x') returning id`));
    const userId = user!.id;
    await expect(
      db.execute(sql`
        insert into financial_adjustments (subject_type, subject_id, kind, delta_minor, reason, reverses_id, created_by_id)
        values ('donation', '22222222-2222-2222-2222-222222222222', 'reversal', -100, 'test', '33333333-3333-3333-3333-333333333333', ${userId})`),
    ).rejects.toThrow();
  });

  it("audit_logs store metadata jsonb (append-only table exists)", async () => {
    await db.execute(sql`
      insert into audit_logs (action, resource, metadata_json) values ('test.action','campaigns','{"ok":true}'::jsonb)`);
    const rows = await db.execute(sql`select count(*)::int as n from audit_logs`);
    expect(rowsOf<{ n: number }>(rows)[0]?.n).toBeGreaterThanOrEqual(1);
  });
});
