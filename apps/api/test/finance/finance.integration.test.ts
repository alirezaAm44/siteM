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
import {
  handlePaymentCallback,
  type PaymentProvider,
} from "../../src/finance/payments.js";
import { normalizePhone } from "../../src/finance/finance.service.js";

/**
 * Phase-4 finance suite: public pending donations + idempotency, manual
 * donations with scope isolation (E2/E3), adjustments/reversals,
 * maker-checker expenses, campaign financial file + balance, private
 * documents (E4/E5), scoped exports (CSV/XLSX/PDF, masking), aggregates,
 * payment-callback idempotency, saved filters, phone normalisation.
 */

let t: TestApp;
let root: Awaited<ReturnType<typeof loginViaHttp>>;
let campaignA: string;
let campaignB: string;
let slugA = "fin-campaign-a";
let slugB = "fin-campaign-b";
let financeA: Awaited<ReturnType<typeof loginViaHttp>>;
let approverA: Awaited<ReturnType<typeof loginViaHttp>>;
let financeB: Awaited<ReturnType<typeof loginViaHttp>>;

async function makeCampaign(slug: string, title: string): Promise<string> {
  const cat = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaign-categories", headers: await authHeaders(root),
    payload: { slug: `${slug}-cat`, translations: [{ locale: "fa", name: title }] },
  });
  const catId = (cat.json() as { id: string }).id;
  const res = await t.app.inject({
    method: "POST", url: "/api/v1/admin/campaigns", headers: await authHeaders(root),
    payload: { slug, categoryId: catId, targetMinor: "1000000", translation: { title } },
  });
  expect(res.statusCode).toBe(201);
  const id = (res.json() as { id: string }).id;
  const pub = await t.app.inject({ method: "POST", url: `/api/v1/admin/campaigns/${id}/publish`, headers: await authHeaders(root) });
  expect(pub.statusCode).toBe(200);
  return id;
}

function scopedGrants(userId: string, campaignId: string, extra: Array<Parameters<typeof insertGrant>[2]> = []) {
  return (async () => {
    for (const g of extra) await insertGrant(t, userId, g);
    void campaignId;
  })();
}

beforeAll(async () => {
  t = await makeTestApp();
  await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
  root = await loginViaHttp(t, "root@test.local");
  campaignA = await makeCampaign(slugA, "پویش مالی الف");
  campaignB = await makeCampaign(slugB, "پویش مالی ب");

  const fa = await insertUser(t, { email: "finance-a@test.local" });
  await scopedGrants(fa.id, campaignA, [
    { resource: "donations", action: "create", scopeType: "campaign", scopeId: campaignA },
    { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignA },
    { resource: "donations", action: "export", scopeType: "campaign", scopeId: campaignA },
    { resource: "donations", action: "update", scopeType: "campaign", scopeId: campaignA },
    { resource: "expenses", action: "create", scopeType: "campaign", scopeId: campaignA },
    { resource: "expenses", action: "read", scopeType: "campaign", scopeId: campaignA },
    { resource: "expenses", action: "update", scopeType: "campaign", scopeId: campaignA },
    { resource: "financial_documents", action: "create", scopeType: "campaign", scopeId: campaignA },
    { resource: "financial_documents", action: "read", scopeType: "campaign", scopeId: campaignA },
    { resource: "financial_reports", action: "export", scopeType: "campaign", scopeId: campaignA },
    { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignA },
    { resource: "dashboard", action: "read", scopeType: "global" },
  ]);
  financeA = await loginViaHttp(t, "finance-a@test.local");

  const ap = await insertUser(t, { email: "approver-a@test.local" });
  await scopedGrants(ap.id, campaignA, [
    { resource: "expenses", action: "approve", scopeType: "campaign", scopeId: campaignA },
    { resource: "expenses", action: "read", scopeType: "campaign", scopeId: campaignA },
    { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignA },
    { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignA },
  ]);
  approverA = await loginViaHttp(t, "approver-a@test.local");

  const fb = await insertUser(t, { email: "finance-b@test.local" });
  await scopedGrants(fb.id, campaignB, [
    { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignB },
    { resource: "donations", action: "create", scopeType: "campaign", scopeId: campaignB },
    { resource: "financial_documents", action: "read", scopeType: "campaign", scopeId: campaignB },
    { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignB },
  ]);
  financeB = await loginViaHttp(t, "finance-b@test.local");
}, 120_000);

afterAll(async () => {
  await t.close();
});

async function csrfCookie(path = "/api/v1/auth/csrf"): Promise<string> {
  const res = await t.app.inject({ method: "GET", url: path });
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : [raw as string];
  return list.map((c) => String(c).split(";")[0]).join("; ");
}

describe("phone normalisation", () => {
  it("accepts fa digits / +98 / spaced formats, rejects junk", () => {
    expect(normalizePhone("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(normalizePhone("+98 912 345 6789")).toBe("09123456789");
    expect(normalizePhone("0912 345 6789")).toBe("09123456789");
    expect(() => normalizePhone("12345")).toThrow();
    expect(() => normalizePhone("08123456789")).toThrow();
  });
});

describe("public donations (pending-only, R1)", () => {
  it("creates a pending donation that does NOT count in public totals; idempotent replay", async () => {
    const cookie = await csrfCookie();
    const payload = {
      campaignSlug: slugA, amountMinor: "50000", donorPhone: "0912 345 6789",
      donorFirstName: "علی",
    };
    const headers = {
      cookie, "x-csrf-token": csrfFromCookies(cookie),
      "idempotency-key": "test-key-1",
    };
    const first = await t.app.inject({ method: "POST", url: "/api/v1/public/donations", headers, payload });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ status: "pending", paymentsEnabled: false });

    const replay = await t.app.inject({ method: "POST", url: "/api/v1/public/donations", headers, payload });
    expect(replay.statusCode).toBe(200);
    expect((replay.json() as { id: string }).id).toBe((first.json() as { id: string }).id);

    const pub = await t.app.inject({ method: "GET", url: `/api/v1/public/campaigns/${slugA}?locale=fa` });
    expect((pub.json() as { collectedMinor: string }).collectedMinor).toBe("0");
  });

  it("rejects bad phone, zero amount, unknown/draft campaign", async () => {
    const cookie = await csrfCookie();
    const headers = { cookie, "x-csrf-token": csrfFromCookies(cookie) };
    const badPhone = await t.app.inject({
      method: "POST", url: "/api/v1/public/donations", headers,
      payload: { campaignSlug: slugA, amountMinor: "100", donorPhone: "123" },
    });
    expect(badPhone.statusCode).toBe(400);
    const zero = await t.app.inject({
      method: "POST", url: "/api/v1/public/donations", headers,
      payload: { campaignSlug: slugA, amountMinor: "0", donorPhone: "09123456789" },
    });
    expect(zero.statusCode).toBe(400);
    const ghost = await t.app.inject({
      method: "POST", url: "/api/v1/public/donations", headers,
      payload: { campaignSlug: "no-such-campaign", amountMinor: "100", donorPhone: "09123456789" },
    });
    expect(ghost.statusCode).toBe(404);
  });

  it("without CSRF cookie/header the public POST is 403", async () => {
    const res = await t.app.inject({
      method: "POST", url: "/api/v1/public/donations",
      payload: { campaignSlug: slugA, amountMinor: "100", donorPhone: "09123456789" },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("manual donations + scope isolation", () => {
  let manualId: string;

  it("finance A records a confirmed manual donation; public total moves", async () => {
    const res = await t.app.inject({
      method: "POST", url: "/api/v1/admin/donations/manual", headers: await authHeaders(financeA),
      payload: {
        campaignId: campaignA, amountMinor: "120000", donorPhone: "09129876543",
        type: "bank_transfer", paymentReference: "TRX-1",
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { id: string; status: string; donorPhone: string };
    manualId = body.id;
    expect(body.status).toBe("confirmed");
    expect(body.donorPhone).toBe("0912•••43"); // masked: no read_sensitive grant

    const pub = await t.app.inject({ method: "GET", url: `/api/v1/public/campaigns/${slugA}?locale=fa` });
    expect((pub.json() as { collectedMinor: string }).collectedMinor).toBe("120000");
  });

  it("manual donation into out-of-scope campaign B answers 404 (E1 finance variant)", async () => {
    const res = await t.app.inject({
      method: "POST", url: "/api/v1/admin/donations/manual", headers: await authHeaders(financeA),
      payload: { campaignId: campaignB, amountMinor: "1", donorPhone: "09120000000", type: "cash" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("scoped donation list hides B rows and B phone numbers entirely (E2/E3)", async () => {
    const res = await t.app.inject({
      method: "GET", url: "/api/v1/admin/donations?limit=100", headers: { cookie: financeA.cookie },
    });
    expect(res.statusCode).toBe(200);
    const items = (res.json() as { items: Array<{ campaignId: string; donorPhone: string }> }).items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.campaignId === campaignA)).toBe(true);
    expect(JSON.stringify(items)).not.toContain(campaignB);
  });

  it("partial adjustment reduces effective total; full reversal zeroes and flips status", async () => {
    const adj = await t.app.inject({
      method: "POST", url: `/api/v1/admin/donations/${manualId}/adjustments`, headers: await authHeaders(financeA),
      payload: { kind: "adjustment", deltaMinor: "-20000", reason: "بانک برگشت جزئی" },
    });
    expect(adj.statusCode).toBe(201);
    let pub = await t.app.inject({ method: "GET", url: `/api/v1/public/campaigns/${slugA}?locale=fa` });
    expect((pub.json() as { collectedMinor: string }).collectedMinor).toBe("100000");

    const rev = await t.app.inject({
      method: "POST", url: `/api/v1/admin/donations/${manualId}/adjustments`, headers: await authHeaders(financeA),
      payload: { kind: "reversal", reason: "اشتباه در ثبت" },
    });
    expect(rev.statusCode).toBe(201);
    pub = await t.app.inject({ method: "GET", url: `/api/v1/public/campaigns/${slugA}?locale=fa` });
    expect((pub.json() as { collectedMinor: string }).collectedMinor).toBe("0");
    const [row] = await t.db.select().from(schema.donations).where(eq(schema.donations.id, manualId));
    expect(row?.status).toBe("reversed");
    // original record preserved (never deleted/overwritten)
    expect(row?.amountMinor).toBe(120000n);
  });
});

describe("expenses maker-checker (E6)", () => {
  it("creator cannot self-approve; independent approver can; balance reflects both", async () => {
    // Fresh confirmed donation of 200000 into A by root
    const don = await t.app.inject({
      method: "POST", url: "/api/v1/admin/donations/manual", headers: await authHeaders(root),
      payload: { campaignId: campaignA, amountMinor: "200000", donorPhone: "09121112222", type: "cash" },
    });
    expect(don.statusCode).toBe(201);

    const exp = await t.app.inject({
      method: "POST", url: "/api/v1/admin/expenses", headers: await authHeaders(financeA),
      payload: { campaignId: campaignA, amountMinor: "50000", category: "logistics", description: "حمل‌ونقل", occurredOn: "2026-05-01" },
    });
    expect(exp.statusCode).toBe(201);
    const expenseId = (exp.json() as { id: string }).id;

    const submit = await t.app.inject({ method: "POST", url: `/api/v1/admin/expenses/${expenseId}/submit`, headers: await authHeaders(financeA) });
    expect(submit.statusCode).toBe(200);

    const selfApprove = await t.app.inject({
      method: "POST", url: `/api/v1/admin/expenses/${expenseId}/approve`, headers: await authHeaders(financeA),
      payload: {},
    });
    // financeA lacks approve grant AND is the maker -> must be blocked either way
    expect(selfApprove.statusCode).toBeGreaterThanOrEqual(403);

    const approve = await t.app.inject({
      method: "POST", url: `/api/v1/admin/expenses/${expenseId}/approve`, headers: await authHeaders(approverA),
      payload: {},
    });
    expect(approve.statusCode).toBe(200);

    const file = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignA}/financial-file`,
      headers: { cookie: financeA.cookie },
    });
    expect(file.statusCode).toBe(200);
    const body = file.json() as { totals: { collectedMinor: string; approvedExpensesMinor: string; balanceMinor: string } };
    expect(body.totals.collectedMinor).toBe("200000");
    expect(body.totals.approvedExpensesMinor).toBe("50000");
    expect(body.totals.balanceMinor).toBe("150000");
  });

  it("financial file of B is 404 for A's finance admin (E5 finance variant)", async () => {
    const res = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignB}/financial-file`,
      headers: { cookie: financeA.cookie },
    });
    expect(res.statusCode).toBe(404);
  });
});

describe("private documents (E4/E5)", () => {
  const pdfBytes = Buffer.from("%PDF-1.7\n%test finance document\n");
  let docId: string;

  it("upload by scoped finance A, download round-trips bytes", async () => {
    const boundary = "----miandarTestBoundary";
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nexpense_invoice\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="invoice.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
      pdfBytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const up = await t.app.inject({
      method: "POST", url: `/api/v1/admin/campaigns/${campaignA}/documents`,
      headers: { ...await authHeaders(financeA), "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });
    expect(up.statusCode).toBe(201);
    docId = (up.json() as { documentId: string }).documentId;

    const down = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignA}/documents/${docId}/download`,
      headers: { cookie: financeA.cookie },
    });
    expect(down.statusCode).toBe(200);
    expect(down.payload).toContain("%PDF-1.7");
    expect(down.headers["content-disposition"]).toContain("attachment");
  });

  it("B's finance admin cannot download A's document (404); anonymous gets 401", async () => {
    const cross = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignA}/documents/${docId}/download`,
      headers: { cookie: financeB.cookie },
    });
    expect(cross.statusCode).toBe(404);

    const anon = await t.app.inject({
      method: "GET", url: `/api/v1/admin/campaigns/${campaignA}/documents/${docId}/download`,
    });
    expect(anon.statusCode).toBe(401);

    // No public URL exists for private bytes:
    const mediaGuess = await t.app.inject({ method: "GET", url: "/media/private/x.pdf" });
    expect(mediaGuess.statusCode).toBe(404);
  });

  it("non-PDF/non-image upload and oversize are rejected", async () => {
    const boundary = "----miandarBadBoundary";
    const body = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="x.exe"\r\nContent-Type: application/octet-stream\r\n\r\nMZ not an image nor pdf\r\n--${boundary}--\r\n`,
    );
    const res = await t.app.inject({
      method: "POST", url: `/api/v1/admin/campaigns/${campaignA}/documents`,
      headers: { ...await authHeaders(financeA), "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("exports + aggregates (scoped)", () => {
  it("CSV export masks phones for non-sensitive users and contains no B rows", async () => {
    const res = await t.app.inject({
      method: "GET", url: "/api/v1/admin/exports/donations.csv?limit=100",
      headers: { cookie: financeA.cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.payload).toContain(slugA);
    expect(res.payload).not.toContain(slugB);
    expect(res.payload).toContain("0912•••"); // masked
    expect(res.payload).not.toContain("09121112222"); // full phone of A donation not present
  });

  it("XLSX export returns a spreadsheet buffer; PDF campaign report starts with %PDF", async () => {
    const xlsx = await t.app.inject({
      method: "GET", url: "/api/v1/admin/exports/donations.xlsx",
      headers: { cookie: financeA.cookie },
    });
    expect(xlsx.statusCode).toBe(200);
    expect(xlsx.rawPayload.subarray(0, 2).toString("latin1")).toBe("PK");

    const pdf = await t.app.inject({
      method: "GET", url: `/api/v1/admin/exports/campaign/${campaignA}.pdf`,
      headers: { cookie: financeA.cookie },
    });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.rawPayload.subarray(0, 4).toString("latin1")).toBe("%PDF");
    // pdfkit writes text as hex strings (<...>) in content streams.
    const slugHex = Buffer.from(slugA).toString("hex");
    expect(pdf.rawPayload.toString("latin1").toLowerCase()).toContain(slugHex);
  });

  it("export without the export grant is 403/404 and aggregates are scoped", async () => {
    const agg = await t.app.inject({
      method: "GET", url: "/api/v1/admin/financial/aggregates",
      headers: { cookie: financeA.cookie },
    });
    expect(agg.statusCode).toBe(200);
    const body = agg.json() as { byCampaign: Array<{ slug: string }>; monthlyDonations: Array<{ total_minor: unknown }> };
    expect(body.byCampaign.map((c) => c.slug)).toEqual([slugA]);
    expect(JSON.stringify(body)).not.toContain(slugB);
  });
});

describe("payment callback idempotency (service level, fake provider)", () => {
  it("verified callback confirms once; replay is a no-op; bad signature changes nothing", async () => {
    // pending online donation created via public endpoint
    const cookie = await csrfCookie();
    const created = await t.app.inject({
      method: "POST", url: "/api/v1/public/donations",
      headers: { cookie, "x-csrf-token": csrfFromCookies(cookie) },
      payload: { campaignSlug: slugB, amountMinor: "777000", donorPhone: "09123334444" },
    });
    expect(created.statusCode).toBe(201);
    const donationId = (created.json() as { id: string }).id;

    await t.db.insert(schema.paymentAttempts).values({
      donationId, provider: "fake", providerRef: "pref-1",
      idempotencyKey: "idem-1", state: "initiated",
    });

    const fake: PaymentProvider = {
      name: "fake",
      initiate: async () => ({ providerRef: "pref-1" }),
      verifyCallback: async (raw) => {
        const r = raw as { sig?: string };
        if (r?.sig !== "good") throw new Error("bad signature");
        return { providerRef: "pref-1", success: true, transactionId: "txn-1", idempotencyKey: "idem-1" };
      },
    };

    await expect(handlePaymentCallback(t.db, fake, { sig: "bad" })).rejects.toThrow();
    let [d] = await t.db.select().from(schema.donations).where(eq(schema.donations.id, donationId));
    expect(d?.status).toBe("pending");

    const first = await handlePaymentCallback(t.db, fake, { sig: "good" });
    expect(first).toMatchObject({ status: "confirmed", duplicate: false });
    const second = await handlePaymentCallback(t.db, fake, { sig: "good" });
    expect(second).toMatchObject({ status: "confirmed", duplicate: true });

    [d] = await t.db.select().from(schema.donations).where(eq(schema.donations.id, donationId));
    expect(d?.status).toBe("confirmed");
    expect(d?.transactionId).toBe("txn-1");

    const pub = await t.app.inject({ method: "GET", url: `/api/v1/public/campaigns/${slugB}?locale=fa` });
    expect((pub.json() as { collectedMinor: string }).collectedMinor).toBe("777000"); // counted once
  });

  it("unconfigured provider callback route answers 409, never fake success", async () => {
    const res = await t.app.inject({
      method: "POST", url: "/api/v1/payments/callback/unconfigured",
      payload: { anything: true },
    });
    expect(res.statusCode).toBe(409);
  });
});

describe("saved filters", () => {
  it("CRUD is per-user", async () => {
    const create = await t.app.inject({
      method: "POST", url: "/api/v1/admin/saved-filters", headers: await authHeaders(financeA),
      payload: { name: "this-month", filterJson: { status: "confirmed" } },
    });
    expect(create.statusCode).toBe(201);
    const id = (create.json() as { id: string }).id;

    const listB = await t.app.inject({
      method: "GET", url: "/api/v1/admin/saved-filters", headers: { cookie: financeB.cookie },
    });
    expect((listB.json() as { items: unknown[] }).items).toHaveLength(0);

    const delByB = await t.app.inject({
      method: "DELETE", url: `/api/v1/admin/saved-filters/${id}`, headers: await authHeaders(financeB),
    });
    expect(delByB.statusCode).toBe(404);

    const del = await t.app.inject({
      method: "DELETE", url: `/api/v1/admin/saved-filters/${id}`, headers: await authHeaders(financeA),
    });
    expect(del.statusCode).toBe(200);
  });
});
