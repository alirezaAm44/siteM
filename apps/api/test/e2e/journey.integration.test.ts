import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
import {
  handlePaymentCallback,
  type PaymentProvider,
} from "../../src/finance/payments.js";

/**
 * Phase-7 end-to-end journey (single narrative across modules):
 * public visitor pledges → pending in finance → verified callback
 * confirms → public total moves → manual donation + adjustment →
 * expense maker-checker → financial-file balance → news goes to the
 * homepage slider → public report approval→publication → contact
 * message lands in admin → audit trail contains the whole story.
 */

let t: TestApp;
let root: Awaited<ReturnType<typeof loginViaHttp>>;
let finance: Awaited<ReturnType<typeof loginViaHttp>>;
let approver: Awaited<ReturnType<typeof loginViaHttp>>;
let editor: Awaited<ReturnType<typeof loginViaHttp>>;
let reportApprover: Awaited<ReturnType<typeof loginViaHttp>>;

let campaignId: string;
const SLUG = "journey-relief";
let publicDonationId: string;
let manualDonationId: string;
let expenseId: string;
let newsSlug = "journey-news";
let reportId: string;

async function publicCollected(): Promise<string> {
  const res = await t.app.inject({ method: "GET", url: `/api/v1/public/campaigns/${SLUG}?locale=fa` });
  expect(res.statusCode).toBe(200);
  return (res.json() as { collectedMinor: string }).collectedMinor;
}

async function csrfCookie(): Promise<string> {
  const res = await t.app.inject({ method: "GET", url: "/api/v1/auth/csrf" });
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : [raw as string];
  return list.map((c) => String(c).split(";")[0]).join("; ");
}

beforeAll(async () => {
  t = await makeTestApp();
  await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
  root = await loginViaHttp(t, "root@test.local");

  const cat = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaign-categories", headers: await authHeaders(root),
    payload: { slug: "journey-cat", translations: [{ locale: "fa", name: "دسته سفر" }] },
  });
  const catId = (cat.json() as { id: string }).id;
  const camp = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaigns", headers: await authHeaders(root),
    payload: {
      slug: SLUG, categoryId: catId, targetMinor: "10000000",
      translation: { title: "پویش سفر جامع" },
    },
  });
  campaignId = (camp.json() as { id: string }).id;
  const pub = await t.app.inject({
    method: "POST", url: `/api/v1/admin/campaigns/${campaignId}/publish`, headers: await authHeaders(root),
  });
  expect(pub.statusCode).toBe(200);

  const scoped = async (email: string, grants: Array<Parameters<typeof insertGrant>[2]>) => {
    const u = await insertUser(t, { email });
    for (const g of grants) await insertGrant(t, u.id, g);
    return loginViaHttp(t, email);
  };

  finance = await scoped("finance@test.local", [
    { resource: "donations", action: "create", scopeType: "campaign", scopeId: campaignId },
    { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignId },
    { resource: "donations", action: "update", scopeType: "campaign", scopeId: campaignId },
    { resource: "donations", action: "export", scopeType: "campaign", scopeId: campaignId },
    { resource: "expenses", action: "create", scopeType: "campaign", scopeId: campaignId },
    { resource: "expenses", action: "read", scopeType: "campaign", scopeId: campaignId },
    { resource: "expenses", action: "update", scopeType: "campaign", scopeId: campaignId },
    { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignId },
  ]);
  approver = await scoped("approver@test.local", [
    { resource: "expenses", action: "approve", scopeType: "campaign", scopeId: campaignId },
    { resource: "expenses", action: "read", scopeType: "campaign", scopeId: campaignId },
  ]);
  editor = await scoped("editor@test.local", [
    { resource: "news", action: "create", scopeType: "global" },
    { resource: "news", action: "read", scopeType: "global" },
    { resource: "news", action: "update", scopeType: "global" },
    { resource: "news", action: "publish", scopeType: "global" },
    { resource: "pages", action: "read", scopeType: "global" },
    { resource: "public_reports", action: "create", scopeType: "global" },
    { resource: "public_reports", action: "read", scopeType: "global" },
    { resource: "public_reports", action: "update", scopeType: "global" },
  ]);
  reportApprover = await scoped("rapp@test.local", [
    { resource: "public_reports", action: "approve", scopeType: "global" },
    { resource: "public_reports", action: "publish", scopeType: "global" },
    { resource: "public_reports", action: "read", scopeType: "global" },
  ]);
}, 120_000);

afterAll(async () => {
  await t.close();
});

describe("journey", () => {
  it("1. public pledge is pending, idempotent, and invisible in totals until verified", async () => {
    const cookie = await csrfCookie();
    const headers = {
      cookie, "x-csrf-token": csrfFromCookies(cookie),
      "idempotency-key": "journey-pledge-1",
    };
    const payload = { campaignSlug: SLUG, amountMinor: "1000000", donorPhone: "09123456789", donorFirstName: "سارا" };
    const first = await t.app.inject({ method: "POST", url: "/api/v1/public/donations", headers, payload });
    expect(first.statusCode).toBe(201);
    publicDonationId = (first.json() as { id: string }).id;
    expect(first.json()).toMatchObject({ status: "pending", paymentsEnabled: false });

    const replay = await t.app.inject({ method: "POST", url: "/api/v1/public/donations", headers, payload });
    expect(replay.statusCode).toBe(200);
    expect((replay.json() as { id: string }).id).toBe(publicDonationId);

    expect(await publicCollected()).toBe("0");

    const adminList = await t.app.inject({
      method: "GET", url: `/api/v1/admin/donations?campaignId=${campaignId}`,
      headers: { cookie: finance.cookie },
    });
    const items = (adminList.json() as { items: Array<{ id: string; status: string; donorPhone: string }> }).items;
    const mine = items.find((i) => i.id === publicDonationId);
    expect(mine?.status).toBe("pending");
    expect(mine?.donorPhone).toBe("0912•••89"); // masked for non-sensitive admin
  });

  it("2. verified callback confirms exactly once; public total moves", async () => {
    await t.db.insert(schema.paymentAttempts).values({
      donationId: publicDonationId, provider: "fake", providerRef: "pref-j1",
      idempotencyKey: "journey-idem-1", state: "initiated",
    });
    const fake: PaymentProvider = {
      name: "fake",
      initiate: async () => ({ providerRef: "pref-j1" }),
      verifyCallback: async () => ({
        providerRef: "pref-j1", success: true, transactionId: "txn-j1", idempotencyKey: "journey-idem-1",
      }),
    };
    const first = await handlePaymentCallback(t.db, fake, {});
    expect(first).toMatchObject({ status: "confirmed", duplicate: false });
    const second = await handlePaymentCallback(t.db, fake, {});
    expect(second).toMatchObject({ status: "confirmed", duplicate: true });
    expect(await publicCollected()).toBe("1000000");
  });

  it("3. manual donation + adjustment keep effective totals consistent", async () => {
    const manual = await t.app.inject({
      method: "POST", url: "/api/v1/admin/donations/manual", headers: await authHeaders(finance),
      payload: { campaignId, amountMinor: "500000", donorPhone: "09129876543", type: "bank_transfer" },
    });
    expect(manual.statusCode).toBe(201);
    manualDonationId = (manual.json() as { id: string }).id;
    expect(await publicCollected()).toBe("1500000");

    const adj = await t.app.inject({
      method: "POST", url: `/api/v1/admin/donations/${manualDonationId}/adjustments`, headers: await authHeaders(finance),
      payload: { kind: "adjustment", deltaMinor: "-500000", reason: "برگشت بانکی" },
    });
    expect(adj.statusCode).toBe(201);
    expect(await publicCollected()).toBe("1000000");
  });

  it("4. expense maker-checker lands in the financial file balance", async () => {
    const exp = await t.app.inject({
      method: "POST", url: "/api/v1/admin/expenses", headers: await authHeaders(finance),
      payload: { campaignId, amountMinor: "400000", category: "logistics", description: "حمل محموله", occurredOn: "2026-06-01" },
    });
    expect(exp.statusCode).toBe(201);
    expenseId = (exp.json() as { id: string }).id;

    const submit = await t.app.inject({
      method: "POST", url: `/api/v1/admin/expenses/${expenseId}/submit`, headers: await authHeaders(finance),
    });
    expect(submit.statusCode).toBe(200);

    const selfApprove = await t.app.inject({
      method: "POST", url: `/api/v1/admin/expenses/${expenseId}/approve`, headers: await authHeaders(finance),
      payload: {},
    });
    expect(selfApprove.statusCode).toBeGreaterThanOrEqual(403);

    const approve = await t.app.inject({
      method: "POST", url: `/api/v1/admin/expenses/${expenseId}/approve`, headers: await authHeaders(approver),
      payload: {},
    });
    expect(approve.statusCode).toBe(200);

    const file = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignId}/financial-file`,
      headers: { cookie: finance.cookie },
    });
    expect(file.statusCode).toBe(200);
    const totals = (file.json() as { totals: { collectedMinor: string; approvedExpensesMinor: string; balanceMinor: string } }).totals;
    expect(totals).toMatchObject({
      collectedMinor: "1000000", approvedExpensesMinor: "400000", balanceMinor: "600000",
    });
  });

  it("5. published news reaches the public slider; report approval→publish reaches public", async () => {
    const news = await t.app.inject({
      method: "POST", url: "/api/v1/admin/news", headers: await authHeaders(editor),
      payload: { slug: newsSlug, translation: { title: "خبر سفر", summary: "خلاصه سفر", bodyHtml: "<p>متن خبر سفر</p>" } },
    });
    expect(news.statusCode).toBe(201);
    const newsId = (news.json() as { id: string }).id;
    const pub = await t.app.inject({
      method: "POST", url: `/api/v1/admin/news/${newsId}/publish`, headers: await authHeaders(editor), payload: {},
    });
    expect(pub.statusCode).toBe(200);

    const slide = await t.app.inject({
      method: "POST", url: "/api/v1/admin/slider-items", headers: await authHeaders(editor),
      payload: { newsArticleId: newsId },
    });
    expect(slide.statusCode).toBe(201);

    const slider = await t.app.inject({ method: "GET", url: "/api/v1/public/slider?locale=fa" });
    const slugs = (slider.json() as { items: Array<{ newsSlug: string }> }).items.map((i) => i.newsSlug);
    expect(slugs).toContain(newsSlug);

    const report = await t.app.inject({
      method: "POST", url: "/api/v1/admin/public-reports", headers: await authHeaders(editor),
      payload: { campaignId, translation: { title: "گزارش سفر جامع", summary: "گزارش", bodyHtml: "<p>بدنه گزارش</p>" } },
    });
    expect(report.statusCode).toBe(201);
    reportId = (report.json() as { id: string }).id;

    const hidden = await t.app.inject({ method: "GET", url: `/api/v1/public/reports/${reportId}?locale=fa` });
    expect(hidden.statusCode).toBe(404);

    await t.app.inject({ method: "POST", url: `/api/v1/admin/public-reports/${reportId}/submit`, headers: await authHeaders(editor) });
    const approve = await t.app.inject({
      method: "POST", url: `/api/v1/admin/public-reports/${reportId}/approve`, headers: await authHeaders(reportApprover), payload: {},
    });
    expect(approve.statusCode).toBe(200);
    const publish = await t.app.inject({
      method: "POST", url: `/api/v1/admin/public-reports/${reportId}/publish`, headers: await authHeaders(reportApprover),
    });
    expect(publish.statusCode).toBe(200);

    const list = await t.app.inject({ method: "GET", url: `/api/v1/public/reports?locale=fa&campaignId=${campaignId}` });
    const ids = (list.json() as { items: Array<{ id: string }> }).items.map((i) => i.id);
    expect(ids).toContain(reportId);
  });

  it("6. contact message flows public→admin; audit trail tells the story", async () => {
    const cookie = await csrfCookie();
    const send = await t.app.inject({
      method: "POST", url: "/api/v1/public/contact-messages",
      headers: { cookie, "x-csrf-token": csrfFromCookies(cookie) },
      payload: { name: "مسافر", contact: "traveler@example.com", message: "پیام سفر آزمایشی" },
    });
    expect(send.statusCode).toBe(201);

    const inbox = await t.app.inject({
      method: "GET", url: "/api/v1/admin/contact-messages", headers: { cookie: editor.cookie },
    });
    expect(inbox.statusCode).toBe(200);
    expect(JSON.stringify(inbox.json())).toContain("پیام سفر آزمایشی");

    const audit = await t.app.inject({
      method: "GET", url: "/api/v1/admin/audit-logs?limit=100", headers: { cookie: root.cookie },
    });
    const text = JSON.stringify(audit.json());
    for (const action of [
      "donations.create_public_pending",
      "donations.create_manual",
      "expenses.approve",
      "news.publish",
      "public_reports.publish",
    ]) {
      expect(text).toContain(action);
    }
  });
});
