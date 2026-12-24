import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authHeaders,
  insertUser,
  loginViaHttp,
  makeTestApp,
  type TestApp,
} from "../helpers.js";

/**
 * Phase-6 public-surface API additions: campaign text search (q),
 * featuredMediaId + gallery mediaId on public payloads (so the web app
 * can build variant URLs), and the public stats aggregate. Drafts must
 * stay invisible to all of them.
 */

let t: TestApp;
let root: Awaited<ReturnType<typeof loginViaHttp>>;
let campaignId: string;
let mediaId: string;

async function uploadPng(): Promise<string> {
  const { default: sharp } = await import("sharp");
  const png = await sharp({
    create: { width: 900, height: 600, channels: 3, background: { r: 20, g: 140, b: 80 } },
  }).png().toBuffer();
  const boundary = "----miandarPubBoundary";
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="x.png"\r\nContent-Type: image/png\r\n\r\n`),
    png,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const res = await t.app.inject({
    method: "POST",
    url: "/api/v1/admin/media",
    headers: { ...(await authHeaders(root)), "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: body,
  });
  expect(res.statusCode).toBe(201);
  return (res.json() as { id: string }).id;
}

beforeAll(async () => {
  t = await makeTestApp();
  await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
  root = await loginViaHttp(t, "root@test.local");

  mediaId = await uploadPng();

  const cat = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaign-categories", headers: await authHeaders(root),
    payload: { slug: "pub-cat", translations: [{ locale: "fa", name: "دسته عمومی" }] },
  });
  expect(cat.statusCode).toBe(201);
  const catId = (cat.json() as { id: string }).id;

  const camp = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaigns", headers: await authHeaders(root),
    payload: {
      slug: "pub-flood-help",
      categoryId: catId,
      featuredMediaId: mediaId,
      targetMinor: "1000000",
      translation: { title: "کمک به سیل‌زدگان خوزستان", summary: "یاری آسیب‌دیدگان سیل", descriptionHtml: "<p>شرح پویش</p>" },
    },
  });
  expect(camp.statusCode).toBe(201);
  campaignId = (camp.json() as { id: string }).id;

  const link = await t.app.inject({
    method: "POST", url: `/api/v1/admin/campaigns/${campaignId}/media`, headers: await authHeaders(root),
    payload: { mediaId, kind: "gallery" },
  });
  expect(link.statusCode).toBe(201);

  const pub = await t.app.inject({
    method: "POST", url: `/api/v1/admin/campaigns/${campaignId}/publish`, headers: await authHeaders(root),
  });
  expect(pub.statusCode).toBe(200);

  // A draft that must never appear in public results.
  const draft = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaigns", headers: await authHeaders(root),
    payload: {
      slug: "pub-draft-secret",
      categoryId: catId,
      targetMinor: "100",
      translation: { title: "پیش‌نویس سیل محرمانه" },
    },
  });
  expect(draft.statusCode).toBe(201);

  // Confirmed donation so stats/collected are non-trivial.
  const don = await t.app.inject({
    method: "POST", url: "/api/v1/admin/donations/manual", headers: await authHeaders(root),
    payload: { campaignId, amountMinor: "250000", donorPhone: "09120001111", type: "cash" },
  });
  expect(don.statusCode).toBe(201);
}, 120_000);

afterAll(async () => {
  await t.close();
});

describe("public campaign search", () => {
  it("finds by fa title substring; drafts excluded; no-match returns empty", async () => {
    const hit = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns?q=%D8%B3%DB%8C%D9%84&locale=fa" });
    expect(hit.statusCode).toBe(200);
    const slugs = (hit.json() as { items: Array<{ slug: string }> }).items.map((i) => i.slug);
    expect(slugs).toContain("pub-flood-help");
    expect(slugs).not.toContain("pub-draft-secret");

    const miss = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns?q=zzz-no-such-text" });
    expect((miss.json() as { items: unknown[] }).items).toHaveLength(0);
  });
});

describe("public campaign media ids", () => {
  it("summary+detail expose featuredMediaId and gallery mediaId; draft slug is 404", async () => {
    const list = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns?locale=fa" });
    const item = (list.json() as { items: Array<{ slug: string; featuredMediaId: string | null }> })
      .items.find((i) => i.slug === "pub-flood-help");
    expect(item?.featuredMediaId).toBe(mediaId);

    const detail = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns/pub-flood-help?locale=fa" });
    expect(detail.statusCode).toBe(200);
    const body = detail.json() as {
      featuredMediaId: string | null;
      gallery: Array<{ mediaId: string; kind: string }>;
      collectedMinor: string;
    };
    expect(body.featuredMediaId).toBe(mediaId);
    expect(body.gallery).toHaveLength(1);
    expect(body.gallery[0]?.mediaId).toBe(mediaId);
    expect(body.collectedMinor).toBe("250000");

    const draft = await t.app.inject({ method: "GET", url: "/api/v1/public/campaigns/pub-draft-secret?locale=fa" });
    expect(draft.statusCode).toBe(404);
  });
});

describe("public stats", () => {
  it("counts only public-visible campaigns and confirmed-effective collections", async () => {
    const res = await t.app.inject({ method: "GET", url: "/api/v1/public/stats" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { campaignsCount: number; collectedMinor: string; reportsCount: number };
    expect(body.campaignsCount).toBe(1); // draft excluded
    expect(body.collectedMinor).toBe("250000");
    expect(typeof body.reportsCount).toBe("number");
  });
});
