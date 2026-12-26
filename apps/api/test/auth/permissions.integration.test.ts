import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  authHeaders,
  insertCampaignFixture,
  insertGrant,
  insertUser,
  loginViaHttp,
  makeTestApp,
  type TestApp,
} from "../helpers.js";
import * as schema from "../../src/db/schema/index.js";
import {
  campaignScopeAllows,
  type Grant,
} from "../../src/permissions/engine.js";

/**
 * PERMISSIONS.md worked examples E1–E10, as far as Phase-2 surfaces reach:
 * engine-level scope resolution (E10 matrix), grant-administration rules
 * (E8), super-admin bypass (E9), and dashboard aggregate scoping (E2 —
 * the query-level guarantee). Campaign-object endpoints (E1/E4/E5/E6/E7)
 * are exercised against the real scoped services in Phases 3–5 suites
 * reusing this engine; the underlying scope builder is proven here.
 */

let t: TestApp;
let rootCookie: Awaited<ReturnType<typeof loginViaHttp>>;
let categoryId: string;
let campaignA: string;
let campaignB: string;

beforeAll(async () => {
  t = await makeTestApp();
  await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
  rootCookie = await loginViaHttp(t, "root@test.local");
  const fx = await insertCampaignFixture(t, "perm2");
  categoryId = fx.categoryId;
  campaignA = fx.campaignA;
  campaignB = fx.campaignB;
}, 120_000);

afterAll(async () => {
  await t.close();
});

const hdr = () => authHeaders(rootCookie);

describe("engine scope resolution (E10 variants)", () => {
  const campA = { campaignId: "", seriesId: null as string | null, categoryId: "" };
  beforeAll(() => {
    campA.campaignId = campaignA;
    campA.categoryId = categoryId;
  });

  it("global grant allows any campaign", () => {
    const grants: Grant[] = [{ resource: "campaigns", action: "update", scopeType: "global", scopeId: null }];
    expect(campaignScopeAllows(grants, false, "campaigns", "update", campA)).toBe(true);
  });

  it("campaign-scoped grant allows only that campaign (E1 core)", () => {
    const grants: Grant[] = [{ resource: "campaigns", action: "update", scopeType: "campaign", scopeId: campaignA }];
    expect(campaignScopeAllows(grants, false, "campaigns", "update", campA)).toBe(true);
    expect(
      campaignScopeAllows(grants, false, "campaigns", "update", {
        campaignId: campaignB, seriesId: null, categoryId,
      }),
    ).toBe(false);
  });

  it("category-scoped grant allows campaigns in that category only", () => {
    const grants: Grant[] = [{ resource: "campaigns", action: "read", scopeType: "category", scopeId: categoryId }];
    expect(campaignScopeAllows(grants, false, "campaigns", "read", campA)).toBe(true);
    expect(
      campaignScopeAllows(grants, false, "campaigns", "read", {
        campaignId: campaignB, seriesId: null, categoryId: "other-cat",
      }),
    ).toBe(false);
  });

  it("series-scoped grant matches via seriesId; wrong action does not match", () => {
    const grants: Grant[] = [{ resource: "donations", action: "read", scopeType: "series", scopeId: "series-1" }];
    const camp = { campaignId: campaignA, seriesId: "series-1", categoryId };
    expect(campaignScopeAllows(grants, false, "donations", "read", camp)).toBe(true);
    expect(campaignScopeAllows(grants, false, "donations", "export", camp)).toBe(false);
    expect(campaignScopeAllows(grants, false, "donations", "read", campA)).toBe(false);
  });

  it("super-admin bypass (E9) and deny-by-default with no grants", () => {
    expect(campaignScopeAllows([], true, "donations", "read", campA)).toBe(true);
    expect(campaignScopeAllows([], false, "donations", "read", campA)).toBe(false);
  });
});

describe("grant administration rules (E8 + validation)", () => {
  let targetId: string;
  let powerlessCookie: Awaited<ReturnType<typeof loginViaHttp>>;
  let managerCookie: Awaited<ReturnType<typeof loginViaHttp>>;

  beforeAll(async () => {
    const u = await insertUser(t, { email: "target@test.local" });
    targetId = u.id;
    const powerless = await insertUser(t, { email: "powerless@test.local" });
    await insertGrant(t, powerless.id, { resource: "users", action: "create", scopeType: "global" });
    powerlessCookie = await loginViaHttp(t, "powerless@test.local");
    const manager = await insertUser(t, { email: "manager@test.local" });
    await insertGrant(t, manager.id, { resource: "users", action: "manage_permissions", scopeType: "global" });
    await insertGrant(t, manager.id, { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignA });
    managerCookie = await loginViaHttp(t, "manager@test.local");
  });

  it("E8: users:create without manage_permissions cannot replace grants (403)", async () => {
    const res = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`,
      headers: await authHeaders(powerlessCookie),
      payload: { grants: [{ resource: "donations", action: "read", scopeType: "global" }] },
    });
    expect(res.statusCode).toBe(403);
  });

  it("non-super manager cannot grant beyond own scope (403 on global finance)", async () => {
    const res = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`,
      headers: await authHeaders(managerCookie),
      payload: { grants: [{ resource: "donations", action: "read", scopeType: "global" }] },
    });
    expect(res.statusCode).toBe(403);
  });

  it("manager CAN grant the scoped permission they themselves hold", async () => {
    const res = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`,
      headers: await authHeaders(managerCookie),
      payload: {
        grants: [
          { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignA },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const rows = await t.db.select().from(schema.permissionGrants).where(eq(schema.permissionGrants.userId, targetId));
    expect(rows).toHaveLength(1);
  });

  it("validation: unknown permission, global-only scoping violation, nonexistent scope target", async () => {
    const unknown = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`, headers: await hdr(),
      payload: { grants: [{ resource: "donations", action: "fly", scopeType: "global" }] },
    });
    expect(unknown.statusCode).toBe(400);

    const scoping = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`, headers: await hdr(),
      payload: { grants: [{ resource: "users", action: "read", scopeType: "campaign", scopeId: campaignA }] },
    });
    expect(scoping.statusCode).toBe(400);

    const ghost = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`, headers: await hdr(),
      payload: { grants: [{ resource: "campaigns", action: "read", scopeType: "campaign", scopeId: "99999999-9999-9999-9999-999999999999" }] },
    });
    expect(ghost.statusCode).toBe(400);
    // failed replacements must not have wiped existing grants
    const rows = await t.db.select().from(schema.permissionGrants).where(eq(schema.permissionGrants.userId, targetId));
    expect(rows).toHaveLength(1);
  });

  it("super-admin can replace grants and the change is audited", async () => {
    const res = await t.app.inject({
      method: "PUT", url: `/api/v1/admin/users/${targetId}/grants`, headers: await hdr(),
      payload: {
        grants: [
          { resource: "dashboard", action: "read", scopeType: "global" },
          { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignA },
          { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignB },
          { resource: "campaigns", action: "read", scopeType: "global" },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const auditRows = await t.db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "users.grants_replace"));
    expect(auditRows.length).toBeGreaterThanOrEqual(1);
  });
});

describe("dashboard aggregate scoping (E2 query-level guarantee)", () => {
  it("scoped admin's totals include only their campaign; super-admin sees all", async () => {
    // confirmed donations: A=5000, B=7000 (direct inserts; finance API is Phase 4)
    await t.db.insert(schema.donations).values([
      { campaignId: campaignA, amountMinor: 5000n, donorPhone: "09120000001", type: "cash", status: "confirmed" },
      { campaignId: campaignB, amountMinor: 7000n, donorPhone: "09120000002", type: "cash", status: "confirmed" },
      { campaignId: campaignA, amountMinor: 9999n, donorPhone: "09120000003", type: "cash", status: "pending" },
    ]);

    const scoped = await insertUser(t, { email: "scoped@test.local" });
    await insertGrant(t, scoped.id, { resource: "dashboard", action: "read", scopeType: "campaign", scopeId: campaignA });
    await insertGrant(t, scoped.id, { resource: "donations", action: "read", scopeType: "campaign", scopeId: campaignA });
    await insertGrant(t, scoped.id, { resource: "campaigns", action: "read", scopeType: "campaign", scopeId: campaignA });
    const s = await loginViaHttp(t, "scoped@test.local");

    const scopedRes = await t.app.inject({
      method: "GET", url: "/api/v1/admin/dashboard/summary", headers: { cookie: s.cookie },
    });
    expect(scopedRes.statusCode).toBe(200);
    const scopedBody = scopedRes.json() as {
      donations: { confirmedCount: number; confirmedTotalMinor: string };
      campaigns: { total: number };
    };
    expect(scopedBody.donations.confirmedCount).toBe(1);
    expect(scopedBody.donations.confirmedTotalMinor).toBe("5000");
    expect(scopedBody.campaigns.total).toBe(1);

    const rootRes = await t.app.inject({
      method: "GET", url: "/api/v1/admin/dashboard/summary", headers: { cookie: rootCookie.cookie },
    });
    const rootBody = rootRes.json() as {
      donations: { confirmedCount: number; confirmedTotalMinor: string };
    };
    expect(rootBody.donations.confirmedTotalMinor).toBe("12000");
  });

  it("user without dashboard:read gets 403", async () => {
    const nobody = await insertUser(t, { email: "nodash@test.local" });
    const s = await loginViaHttp(t, "nodash@test.local");
    const res = await t.app.inject({
      method: "GET", url: "/api/v1/admin/dashboard/summary", headers: { cookie: s.cookie },
    });
    expect(res.statusCode).toBe(403);
  });
});
