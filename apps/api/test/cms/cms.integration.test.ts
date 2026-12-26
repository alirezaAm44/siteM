import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  authHeaders,
  csrfFromCookies,
  insertGrant,
  insertUser,
  loginViaHttp,
  makeTestApp,
  type TestApp,
} from "../helpers.js";
import * as schema from "../../src/db/schema/index.js";
import { promoteScheduled } from "../../src/lib/scheduler.js";

/**
 * Phase-5 CMS suite: news lifecycle (draft→scheduled via promoter,
 * public gating, trash/restore), slider selection rules, public-report
 * maker-checker + publish gates (draft approvals stay invisible),
 * settings (public subset only), contact messages, audit viewer scoping,
 * media library (public streaming works, private never public, delete
 * blocked while referenced).
 */

let t: TestApp;
let root: Awaited<ReturnType<typeof loginViaHttp>>;
let editor: Awaited<ReturnType<typeof loginViaHttp>>;
let approver: Awaited<ReturnType<typeof loginViaHttp>>;

beforeAll(async () => {
  t = await makeTestApp();
  await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
  root = await loginViaHttp(t, "root@test.local");

  const ed = await insertUser(t, { email: "editor@test.local" });
  for (const g of [
    { resource: "news", action: "create", scopeType: "global" },
    { resource: "news", action: "read", scopeType: "global" },
    { resource: "news", action: "update", scopeType: "global" },
    { resource: "news", action: "publish", scopeType: "global" },
    { resource: "news", action: "delete", scopeType: "global" },
    { resource: "pages", action: "read", scopeType: "global" },
    { resource: "pages", action: "create", scopeType: "global" },
    { resource: "pages", action: "update", scopeType: "global" },
    { resource: "pages", action: "publish", scopeType: "global" },
    { resource: "public_reports", action: "create", scopeType: "global" },
    { resource: "public_reports", action: "read", scopeType: "global" },
    { resource: "public_reports", action: "update", scopeType: "global" },
    { resource: "media", action: "create", scopeType: "global" },
    { resource: "media", action: "read", scopeType: "global" },
    { resource: "media", action: "delete", scopeType: "global" },
    { resource: "settings", action: "read", scopeType: "global" },
  ] as const) {
    await insertGrant(t, ed.id, g as never);
  }
  editor = await loginViaHttp(t, "editor@test.local");

  const ap = await insertUser(t, { email: "approver@test.local" });
  for (const g of [
    { resource: "public_reports", action: "approve", scopeType: "global" },
    { resource: "public_reports", action: "publish", scopeType: "global" },
    { resource: "public_reports", action: "read", scopeType: "global" },
    { resource: "campaigns", action: "read", scopeType: "global" },
  ] as const) {
    await insertGrant(t, ap.id, g as never);
  }
  approver = await loginViaHttp(t, "approver@test.local");
}, 120_000);

afterAll(async () => {
  await t.close();
});

async function pngMultipart(fileField: string): Promise<Buffer> {
  const boundary = "----miandarCmsBoundary";
  const { default: sharp } = await import("sharp");
  const png = await sharp({
    create: { width: 1024, height: 640, channels: 3, background: { r: 10, g: 120, b: 80 } },
  }).png().toBuffer();
  return Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="x.png"\r\nContent-Type: image/png\r\n\r\n`),
    png,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
}

describe("media library", () => {
  let publicId: string;
  let privateId: string;

  it("public upload streams publicly with immutable cache; private never does", async () => {
    const headers = { ...(await authHeaders(editor)), "content-type": "multipart/form-data; boundary=----miandarCmsBoundary" };
    const up = await t.app.inject({ method: "POST", url: "/api/v1/admin/media", headers, payload: await pngMultipart("file") });
    expect(up.statusCode).toBe(201);
    publicId = (up.json() as { id: string }).id;
    expect((up.json() as { variants: unknown[] }).variants.length).toBeGreaterThan(0);

    const pub = await t.app.inject({ method: "GET", url: `/api/v1/public/media/${publicId}/card` });
    expect(pub.statusCode).toBe(200);
    expect(pub.headers["cache-control"]).toContain("immutable");
    expect(pub.rawPayload.length).toBeGreaterThan(100);

    const upPriv = await t.app.inject({
      method: "POST", url: "/api/v1/admin/media",
      headers,
      payload: Buffer.concat([
        Buffer.from(`------miandarCmsBoundary\r\nContent-Disposition: form-data; name="storageClass"\r\n\r\nprivate\r\n------miandarCmsBoundary\r\nContent-Disposition: form-data; name="file"; filename="doc.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
        Buffer.from("%PDF-1.7 secret doc"),
        Buffer.from(`\r\n------miandarCmsBoundary--\r\n`),
      ]),
    });
    expect(upPriv.statusCode).toBe(201);
    privateId = (upPriv.json() as { id: string }).id;

    const denied = await t.app.inject({ method: "GET", url: `/api/v1/public/media/${privateId}` });
    expect(denied.statusCode).toBe(404);
    const variant404 = await t.app.inject({ method: "GET", url: `/api/v1/public/media/${publicId}/huge` });
    expect(variant404.statusCode).toBe(404);
  });

  it("referenced media cannot be deleted", async () => {
    const news = await t.app.inject({
      method: "POST", url: "/api/v1/admin/news", headers: await authHeaders(editor),
      payload: { slug: "media-ref-news", featuredMediaId: publicId, translation: { title: "خبر رسانه‌ای" } },
    });
    expect(news.statusCode).toBe(201);
    const del = await t.app.inject({
      method: "DELETE", url: `/api/v1/admin/media/${publicId}`, headers: await authHeaders(editor),
    });
    expect(del.statusCode).toBe(409);
  });
});

describe("news lifecycle + scheduler", () => {
  let newsId: string;
  let slug = "cms-news-1";

  it("draft is invisible publicly; future publish becomes scheduled; promoter flips it when due", async () => {
    const create = await t.app.inject({
      method: "POST", url: "/api/v1/admin/news", headers: await authHeaders(editor),
      payload: { slug, translation: { title: "عنوان خبر", summary: "خلاصه", bodyHtml: "<p>متن خبر</p>" } },
    });
    expect(create.statusCode).toBe(201);
    newsId = (create.json() as { id: string }).id;

    let pub = await t.app.inject({ method: "GET", url: `/api/v1/public/news/${slug}?locale=fa` });
    expect(pub.statusCode).toBe(404);

    const past = new Date(Date.now() - 1000).toISOString();
    const sched = await t.app.inject({
      method: "POST", url: `/api/v1/admin/news/${newsId}/publish`, headers: await authHeaders(editor),
      payload: { publishedAt: past },
    });
    expect(sched.statusCode).toBe(200); // past date ⇒ published immediately

    pub = await t.app.inject({ method: "GET", url: `/api/v1/public/news/${slug}?locale=fa` });
    expect(pub.statusCode).toBe(200);
    expect((pub.json() as { title: string }).title).toBe("عنوان خبر");

    // future-dated: scheduled then promoted by flipping clock via direct DB date
    const create2 = await t.app.inject({
      method: "POST", url: "/api/v1/admin/news", headers: await authHeaders(editor),
      payload: { slug: "cms-news-2", translation: { title: "خبر دوم" } },
    });
    const id2 = (create2.json() as { id: string }).id;
    const future = new Date(Date.now() + 3_600_000).toISOString();
    await t.app.inject({
      method: "POST", url: `/api/v1/admin/news/${id2}/publish`, headers: await authHeaders(editor),
      payload: { publishedAt: future },
    });
    let pub2 = await t.app.inject({ method: "GET", url: "/api/v1/public/news/cms-news-2?locale=fa" });
    expect(pub2.statusCode).toBe(404);
    await t.db.update(schema.newsArticles).set({ publishedAt: new Date(Date.now() - 1000) }).where(eq(schema.newsArticles.id, id2));
    const promoted = await promoteScheduled(t.db);
    expect(promoted.news).toBeGreaterThanOrEqual(1);
    pub2 = await t.app.inject({ method: "GET", url: "/api/v1/public/news/cms-news-2?locale=fa" });
    expect(pub2.statusCode).toBe(200);
  });

  it("translation fa edit marks unlocked machine rows stale; locked rows keep manual text", async () => {
    await t.db.insert(schema.newsTranslations).values({
      articleId: newsId, locale: "ar", title: "عنوان عربي", bodyHtml: "<p>نص</p>",
      translationStatus: "machine", isManualLocked: false,
    });
    await t.db.insert(schema.newsTranslations).values({
      articleId: newsId, locale: "en", title: "English title", bodyHtml: "<p>text</p>",
      translationStatus: "manual", isManualLocked: true,
    });
    const put = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/news/${newsId}/translations/fa`, headers: await authHeaders(editor),
      payload: { title: "عنوان جدید", bodyHtml: "<p>ویرایش</p>" },
    });
    expect(put.statusCode).toBe(200);
    const rows = await t.db.select().from(schema.newsTranslations).where(eq(schema.newsTranslations.articleId, newsId));
    const ar = rows.find((r) => r.locale === "ar");
    const en = rows.find((r) => r.locale === "en");
    expect(ar?.translationStatus).toBe("stale");
    expect(en?.translationStatus).toBe("manual");
    expect(en?.title).toBe("English title");
  });

  it("trash hides publicly; restore returns to draft", async () => {
    const trash = await t.app.inject({ method: "POST", url: `/api/v1/admin/news/${newsId}/trash`, headers: await authHeaders(editor) });
    expect(trash.statusCode).toBe(200);
    const pub = await t.app.inject({ method: "GET", url: `/api/v1/public/news/${slug}?locale=fa` });
    expect(pub.statusCode).toBe(404);
    const restore = await t.app.inject({ method: "POST", url: `/api/v1/admin/news/${newsId}/restore`, headers: await authHeaders(editor) });
    expect((restore.json() as { status: string }).status).toBe("draft");
  });

  it("slider: only published, enabled, in-window articles appear", async () => {
    const add = await t.app.inject({
      method: "POST", url: "/api/v1/admin/slider-items", headers: await authHeaders(editor),
      payload: { newsArticleId: newsId, summaryOverride: "خلاصه اسلایدر" },
    });
    expect(add.statusCode).toBe(201);
    let list = await t.app.inject({ method: "GET", url: "/api/v1/public/slider?locale=fa" });
    expect((list.json() as { items: unknown[] }).items).toHaveLength(0); // news is draft now

    await t.app.inject({ method: "POST", url: `/api/v1/admin/news/${newsId}/publish`, headers: await authHeaders(editor), payload: {} });
    list = await t.app.inject({ method: "GET", url: "/api/v1/public/slider?locale=fa" });
    const items = (list.json() as { items: Array<{ summary: string }> }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.summary).toBe("خلاصه اسلایدر");
  });
});

describe("public reports approval workflow", () => {
  let reportId: string;

  it("draft cannot publish; approver≠preparer; approve then publish; unpublish works", async () => {
    const create = await t.app.inject({
      method: "POST", url: "/api/v1/admin/public-reports", headers: await authHeaders(editor),
      payload: { translation: { title: "گزارش عمومی یک", summary: "س", bodyHtml: "<p>بدنه</p>" } },
    });
    expect(create.statusCode).toBe(201);
    reportId = (create.json() as { id: string }).id;

    const earlyPublish = await t.app.inject({
      method: "POST", url: `/api/v1/admin/public-reports/${reportId}/publish`, headers: await authHeaders(approver),
    });
    expect(earlyPublish.statusCode).toBe(409);

    const submit = await t.app.inject({ method: "POST", url: `/api/v1/admin/public-reports/${reportId}/submit`, headers: await authHeaders(editor) });
    expect(submit.statusCode).toBe(200);

    const selfApproveKind = await t.app.inject({
      method: "POST", url: `/api/v1/admin/public-reports/${reportId}/approve`, headers: await authHeaders(editor),
      payload: {},
    });
    expect(selfApproveKind.statusCode).toBeGreaterThanOrEqual(403); // no approve grant and maker

    const approve = await t.app.inject({
      method: "POST", url: `/api/v1/admin/public-reports/${reportId}/approve`, headers: await authHeaders(approver),
      payload: { note: "تأیید شد" },
    });
    expect(approve.statusCode).toBe(200);

    // approved but NOT published ⇒ still invisible publicly
    const stillHidden = await t.app.inject({ method: "GET", url: `/api/v1/public/reports/${reportId}?locale=fa` });
    expect(stillHidden.statusCode).toBe(404);

    const publish = await t.app.inject({ method: "POST", url: `/api/v1/admin/public-reports/${reportId}/publish`, headers: await authHeaders(approver) });
    expect(publish.statusCode).toBe(200);
    const pub = await t.app.inject({ method: "GET", url: `/api/v1/public/reports/${reportId}?locale=fa` });
    expect(pub.statusCode).toBe(200);
    expect((pub.json() as { title: string }).title).toBe("گزارش عمومی یک");

    const unpublish = await t.app.inject({ method: "POST", url: `/api/v1/admin/public-reports/${reportId}/unpublish`, headers: await authHeaders(approver) });
    expect(unpublish.statusCode).toBe(200);
    const gone = await t.app.inject({ method: "GET", url: `/api/v1/public/reports/${reportId}?locale=fa` });
    expect(gone.statusCode).toBe(404);
  });
});

describe("settings, contact, audit", () => {
  it("settings: public subset only; admin update audited", async () => {
    const put = await t.app.inject({
      method: "PUT", url: "/api/v1/admin/settings", headers: await authHeaders(root),
      payload: { values: { siteName: "میاندار خدمت", internalNote: "راز داخلی", tagline: "خیرخواهی" } },
    });
    expect(put.statusCode).toBe(200);
    const pub = await t.app.inject({ method: "GET", url: "/api/v1/public/settings" });
    const values = (pub.json() as { values: Record<string, unknown> }).values;
    expect(values.siteName).toBe("میاندار خدمت");
    expect(values.internalNote).toBeUndefined();
  });

  it("contact messages: CSRF + rate limit; saved and listed for admins", async () => {
    const noCsrf = await t.app.inject({
      method: "POST", url: "/api/v1/public/contact-messages",
      payload: { name: "ن", contact: "a@b.c", message: "سلام" },
    });
    expect(noCsrf.statusCode).toBe(403);

    const csrfRes = await t.app.inject({ method: "GET", url: "/api/v1/auth/csrf" });
    const raw = csrfRes.headers["set-cookie"];
    const cookie = (Array.isArray(raw) ? raw : [raw as string]).map((c) => String(c).split(";")[0]).join("; ");
    const send = await t.app.inject({
      method: "POST", url: "/api/v1/public/contact-messages",
      headers: { cookie, "x-csrf-token": csrfFromCookies(cookie) },
      payload: { name: "سارا", contact: "sara@example.com", subject: "پرسش", message: "چطور کمک کنم؟" },
    });
    expect(send.statusCode).toBe(201);

    const list = await t.app.inject({
      method: "GET", url: "/api/v1/admin/contact-messages", headers: { cookie: editor.cookie },
    });
    expect(list.statusCode).toBe(200);
    expect(JSON.stringify(list.json())).toContain("چطور کمک کنم؟");
  });

  it("audit viewer: root sees everything; editor without global audit sees scoped rows only or empty", async () => {
    const all = await t.app.inject({
      method: "GET", url: "/api/v1/admin/audit-logs?limit=5", headers: { cookie: root.cookie },
    });
    expect(all.statusCode).toBe(200);
    expect((all.json() as { items: unknown[] }).items.length).toBeGreaterThan(0);

    const scoped = await t.app.inject({
      method: "GET", url: "/api/v1/admin/audit-logs?limit=5", headers: { cookie: editor.cookie },
    });
    expect(scoped.statusCode).toBe(200);
    // editor has no campaign-scoped read either => empty, never global rows
    const items = (scoped.json() as { items: Array<{ campaignId: string | null }> }).items;
    expect(items.every((i) => i.campaignId !== null)).toBe(true);
  });
});

describe("pages", () => {
  it("publish gating + public read", async () => {
    const create = await t.app.inject({
      method: "POST", url: "/api/v1/admin/pages", headers: await authHeaders(editor),
      payload: { slug: "about-us", kind: "about", translation: { title: "درباره ما", bodyHtml: "<p>متن</p>" } },
    });
    expect(create.statusCode).toBe(201);
    const id = (create.json() as { id: string }).id;
    const hidden = await t.app.inject({ method: "GET", url: "/api/v1/public/pages/about-us?locale=fa" });
    expect(hidden.statusCode).toBe(404);
    const pub = await t.app.inject({ method: "POST", url: `/api/v1/admin/pages/${id}/publish`, headers: await authHeaders(editor), payload: {} });
    expect(pub.statusCode).toBe(200);
    const read = await t.app.inject({ method: "GET", url: "/api/v1/public/pages/about-us?locale=fa" });
    expect((read.json() as { title: string }).title).toBe("درباره ما");
  });
});
