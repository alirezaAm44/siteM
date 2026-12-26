import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  authHeaders,
  insertGrant,
  insertUser,
  loginViaHttp,
  makeTestApp,
  type TestApp,
} from "../helpers.js";
import * as schema from "../../src/db/schema/index.js";
import { autoTranslateCampaign, type MachineTranslator } from "../../src/i18n/translator.js";

let t: TestApp;
let root: Awaited<ReturnType<typeof loginViaHttp>>;

beforeAll(async () => {
  t = await makeTestApp();
  await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
  root = await loginViaHttp(t, "root@test.local");
}, 120_000);

afterAll(async () => {
  await t.close();
});

const hdr = () => authHeaders(root);

async function createCategory(slug: string, name = "دسته") {
  const res = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaign-categories", headers: await hdr(),
    payload: { slug, translations: [{ locale: "fa", name }] },
  });
  expect(res.statusCode).toBe(201);
  return res.json() as { id: string; slug: string };
}

async function createCampaign(
  body: Record<string, unknown>,
  headers: Record<string, string>,
) {
  return t.app.inject({
    method: "POST", url: "/api/v1/admin/campaigns", headers, payload: body,
  });
}

describe("categories (dynamic, FR-B1)", () => {
  it("create + duplicate slug 409 + invalid slug 400", async () => {
    await createCategory("family-support");
    const dup = await t.app.inject({
      method: "POST", url: "/api/v1/admin/campaign-categories", headers: await hdr(),
      payload: { slug: "family-support" },
    });
    expect(dup.statusCode).toBe(409);
    const bad = await t.app.inject({
      method: "POST", url: "/api/v1/admin/campaign-categories", headers: await hdr(),
      payload: { slug: "Bad Slug!" },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("disable hides from public categories; reorder persists sortOrder", async () => {
    const a = await createCategory("cat-a", "الف");
    const b = await createCategory("cat-b", "ب");
    const patch = await t.app.inject({
      method: "PATCH", url: `/api/v1/admin/campaign-categories/${b.id}`,
      headers: await hdr(), payload: { sortOrder: -5 },
    });
    expect(patch.statusCode).toBe(200);
    const pub = await t.app.inject({ method: "GET", url: "/api/v1/public/categories?locale=fa" });
    const items = (pub.json() as { items: Array<{ slug: string }> }).items;
    expect(items[0]?.slug).toBe("cat-b");

    await t.app.inject({
      method: "PATCH", url: `/api/v1/admin/campaign-categories/${a.id}`,
      headers: await hdr(), payload: { isActive: false },
    });
    const pub2 = await t.app.inject({ method: "GET", url: "/api/v1/public/categories?locale=fa" });
    expect((pub2.json() as { items: Array<{ slug: string }> }).items.map((i) => i.slug)).not.toContain("cat-a");
  });

  it("deleting a category with campaigns is a 409 conflict", async () => {
    const cat = await createCategory("with-campaigns");
    const created = await createCampaign({
      slug: "del-test-campaign", categoryId: cat.id, targetMinor: "1000",
      translation: { title: "پویش" },
    }, await hdr());
    expect(created.statusCode).toBe(201);
    const del = await t.app.inject({
      method: "DELETE", url: `/api/v1/admin/campaign-categories/${cat.id}`, headers: await hdr(),
    });
    expect(del.statusCode).toBe(409);
  });
});

describe("campaigns CRUD + scoping (E1/E2/E10 at API level)", () => {
  let catX: string;
  let catY: string;
  let campaignA: string;
  let campaignB: string;
  let scopedCookie: Awaited<ReturnType<typeof loginViaHttp>>;

  beforeAll(async () => {
    catX = (await createCategory("scope-x-cat")).id;
    catY = (await createCategory("scope-y-cat")).id;
    const a = await createCampaign({
      slug: "scope-campaign-a", categoryId: catX, targetMinor: "100000",
      translation: { title: "پویش الف", summary: "خلاصه" },
    }, await hdr());
    campaignA = (a.json() as { id: string }).id;
    const b = await createCampaign({
      slug: "scope-campaign-b", categoryId: catY, targetMinor: "200000",
      internalNotes: "یادداشت داخلی محرمانه",
      translation: { title: "پویش ب" },
    }, await hdr());
    campaignB = (b.json() as { id: string }).id;

    const scoped = await insertUser(t, { email: "scoped-campaigns@test.local" });
    await insertGrant(t, scoped.id, { resource: "campaigns", action: "read", scopeType: "category", scopeId: catX });
    await insertGrant(t, scoped.id, { resource: "campaigns", action: "create", scopeType: "category", scopeId: catX });
    await insertGrant(t, scoped.id, { resource: "campaigns", action: "update", scopeType: "category", scopeId: catX });
    await insertGrant(t, scoped.id, { resource: "dashboard", action: "read", scopeType: "global" });
    scopedCookie = await loginViaHttp(t, "scoped-campaigns@test.local");
  });

  it("scoped list shows only in-scope campaigns (E2)", async () => {
    const res = await t.app.inject({
      method: "GET", url: "/api/v1/admin/campaigns", headers: { cookie: scopedCookie.cookie },
    });
    expect(res.statusCode).toBe(200);
    const slugs = (res.json() as { items: Array<{ slug: string }> }).items.map((i) => i.slug);
    expect(slugs).toContain("scope-campaign-a");
    expect(slugs).not.toContain("scope-campaign-b");
  });

  it("scoped get/update of out-of-scope campaign B answers 404 (E1)", async () => {
    const get = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignB}`, headers: { cookie: scopedCookie.cookie },
    });
    expect(get.statusCode).toBe(404);
    const patch = await t.app.inject({
      method: "PATCH", url: `/api/v1/admin/campaigns/${campaignB}`,
      headers: await authHeaders(scopedCookie), payload: { locationText: "x" },
    });
    expect(patch.statusCode).toBe(404);
    const [row] = await t.db.select().from(schema.campaigns).where(eq(schema.campaigns.id, campaignB));
    expect(row?.locationText).not.toBe("x");
  });

  it("create in-scope category allowed; out-of-scope category 403 (E10)", async () => {
    const ok = await createCampaign({
      slug: "scope-campaign-a2", categoryId: catX, targetMinor: "5000",
      translation: { title: "الف۲" },
    }, await authHeaders(scopedCookie));
    expect(ok.statusCode).toBe(201);

    const denied = await createCampaign({
      slug: "scope-campaign-b2", categoryId: catY, targetMinor: "5000",
      translation: { title: "ب۲" },
    }, await authHeaders(scopedCookie));
    expect(denied.statusCode).toBe(403);
  });

  it("publish requires campaigns:publish in scope (403 without, 200 with)", async () => {
    const noPub = await t.app.inject({
      method: "POST", url: `/api/v1/admin/campaigns/${campaignA}/publish`,
      headers: await authHeaders(scopedCookie),
    });
    expect(noPub.statusCode).toBe(403); // readable campaign, missing publish action -> 403 (exists, forbidden)

    await insertUser(t, { email: "publisher@test.local" });
    const pub = await insertUser(t, { email: "publisher2@test.local" });
    await insertGrant(t, pub.id, { resource: "campaigns", action: "publish", scopeType: "category", scopeId: catX });
    await insertGrant(t, pub.id, { resource: "campaigns", action: "read", scopeType: "category", scopeId: catX });
    const pubCookie = await loginViaHttp(t, "publisher2@test.local");
    const ok = await t.app.inject({
      method: "POST", url: `/api/v1/admin/campaigns/${campaignA}/publish`,
      headers: await authHeaders(pubCookie),
    });
    expect(ok.statusCode).toBe(200);
  });

  it("public detail: published visible, internalNotes absent, collected = confirmed-only", async () => {
    // B is still draft: public 404
    const draft = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns/scope-campaign-b?locale=fa" });
    expect(draft.statusCode).toBe(404);

    // publish B as root, add donations directly (finance API is Phase 4)
    await t.app.inject({ method: "POST", url: `/api/v1/admin/campaigns/${campaignB}/publish`, headers: await hdr() });
    await t.db.insert(schema.donations).values([
      { campaignId: campaignB, amountMinor: 30000n, donorPhone: "09120000001", type: "cash", status: "confirmed" },
      { campaignId: campaignB, amountMinor: 99999n, donorPhone: "09120000002", type: "cash", status: "pending" },
      { campaignId: campaignB, amountMinor: 5000n, donorPhone: "09120000003", type: "online", status: "failed" },
    ]);

    const pub = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns/scope-campaign-b?locale=fa" });
    expect(pub.statusCode).toBe(200);
    const body = pub.json() as Record<string, unknown>;
    expect(body.collectedMinor).toBe("30000");
    expect(body.progressPercent).toBe(15); // 30000/200000
    expect(body).not.toHaveProperty("internalNotes");
    expect(body.title).toBe("پویش ب");
  });

  it("public list excludes drafts; missing locale translation falls back to fa", async () => {
    const list = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns?locale=en&limit=100" });
    const items = (list.json() as { items: Array<{ slug: string; title: string; locale: string }> }).items;
    const a = items.find((i) => i.slug === "scope-campaign-a");
    expect(a).toBeTruthy();
    expect(a?.locale).toBe("fa"); // en row missing -> fa fallback is explicit
  });
});

describe("series stages (FR-B2)", () => {
  it("public detail of a stage lists sibling stages with totals", async () => {
    const cat = await createCategory("series-cat");
    const seriesRes = await t.app.inject({
      method: "POST", url: "/api/v1/admin/campaign-series", headers: await hdr(),
      payload: { slug: "support-families", translations: [{ locale: "fa", name: "حمایت از خانواده‌ها" }] },
    });
    expect(seriesRes.statusCode).toBe(201);
    const seriesId = (seriesRes.json() as { id: string }).id;

    const mk = async (slug: string, title: string, publish = true) => {
      const res = await createCampaign({
        slug, categoryId: cat.id, seriesId, targetMinor: "10000",
        translation: { title },
      }, await hdr());
      expect(res.statusCode).toBe(201);
      const id = (res.json() as { id: string }).id;
      if (publish) await t.app.inject({ method: "POST", url: `/api/v1/admin/campaigns/${id}/publish`, headers: await hdr() });
      return id;
    };
    await mk("stage-1", "مرحله یک");
    const stage2 = await mk("stage-2", "مرحله دو");

    const detail = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns/stage-2?locale=fa" });
    const body = detail.json() as { seriesStages: Array<{ slug: string; isCurrent: boolean }> };
    expect(body.seriesStages.map((s) => s.slug).sort()).toEqual(["stage-1", "stage-2"]);
    expect(body.seriesStages.find((s) => s.isCurrent)?.slug).toBe("stage-2");
    void stage2;
  });
});

describe("translations: manual lock + MT interface (FR-A8)", () => {
  it("manual ar translation locks; auto-translate (fake provider) never overwrites it", async () => {
    const cat = await createCategory("i18n-cat");
    const created = await createCampaign({
      slug: "i18n-campaign", categoryId: cat.id, targetMinor: "1000",
      translation: { title: "عنوان فارسی", summary: "خلاصه" },
    }, await hdr());
    const campaignId = (created.json() as { id: string }).id;

    // Manual English edit -> locked
    const put = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/campaigns/${campaignId}/translations/en`,
      headers: await hdr(),
      payload: { title: "Hand-written English" },
    });
    expect(put.statusCode).toBe(200);

    const fake: MachineTranslator = {
      configured: true,
      translate: async (input) => ({
        title: `MT:${input.title}`,
        summary: input.summary ? `MT:${input.summary}` : null,
        descriptionHtml: input.descriptionHtml,
      }),
    };
    const result = await autoTranslateCampaign(t.db, campaignId, ["en", "ar"], fake);
    expect(result.translated).toEqual(["ar"]);
    expect(result.skippedLocked).toEqual(["en"]);

    const rows = await t.db.select().from(schema.campaignTranslations)
      .where(eq(schema.campaignTranslations.campaignId, campaignId));
    const en = rows.find((r) => r.locale === "en");
    const ar = rows.find((r) => r.locale === "ar");
    expect(en?.title).toBe("Hand-written English");
    expect(en?.isManualLocked).toBe(true);
    expect(ar?.title).toBe("MT:عنوان فارسی");
    expect(ar?.translationStatus).toBe("machine");
  });

  it("route with unconfigured provider reports providerConfigured=false and changes nothing", async () => {
    const rowsBefore = await t.db.select().from(schema.campaignTranslations)
      .where(eq(schema.campaignTranslations.campaignId, (await t.db.select({ id: schema.campaigns.id }).from(schema.campaigns).where(eq(schema.campaigns.slug, "i18n-campaign")).limit(1))[0]!.id));
    const id = rowsBefore[0]!.campaignId;
    const res = await t.app.inject({
      method: "POST", url: `/api/v1/admin/campaigns/${id}/auto-translate`,
      headers: await hdr(), payload: { locales: ["ar"] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ providerConfigured: false, translated: [] });
  });

  it("stored-XSS payload in description is sanitised on write", async () => {
    const cat = await createCategory("xss-cat");
    const created = await createCampaign({
      slug: "xss-campaign", categoryId: cat.id, targetMinor: "1000",
      translation: {
        title: "x",
        descriptionHtml: '<p onclick="alert(1)">hi</p><script>alert(2)</script><a href="javascript:alert(3)">x</a>',
      },
    }, await hdr());
    expect(created.statusCode).toBe(201);
    const id = (created.json() as { id: string }).id;
    const [tr] = await t.db.select().from(schema.campaignTranslations)
      .where(eq(schema.campaignTranslations.campaignId, id));
    expect(tr?.descriptionHtml).not.toContain("script");
    expect(tr?.descriptionHtml).not.toContain("onclick");
    expect(tr?.descriptionHtml).not.toContain("javascript:");
    expect(tr?.descriptionHtml).toContain("<p>hi</p>");
  });
});
