import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authHeaders,
  insertUser,
  loginViaHttp,
  makeTestApp,
  rowsOf,
  type TestApp,
} from "../helpers.js";
import { eq, sql } from "drizzle-orm";
import * as schema from "../../src/db/schema/index.js";
import { totpCode, base32Decode } from "../../src/identity/totp.js";

let t: TestApp;

beforeAll(async () => {
  t = await makeTestApp();
}, 120_000);

afterAll(async () => {
  await t.close();
});

describe("login, session, logout", () => {
  it("rejects wrong password and unknown email with the same generic 401", async () => {
    await insertUser(t, { email: "alice@test.local" });
    const wrong = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "alice@test.local", password: "nope-nope-nope" },
    });
    const unknown = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "ghost@test.local", password: "nope-nope-nope" },
    });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json()).toEqual(unknown.json());
    expect(wrong.payload).not.toContain("alice");
  });

  it("logs in, sets HttpOnly session cookie, /me works, logout revokes", async () => {
    const s = await loginViaHttp(t, "alice@test.local");
    const res = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "alice@test.local", password: "test-password-123" },
    });
    const setCookie = JSON.stringify(res.headers["set-cookie"] ?? "");
    expect(setCookie).toContain("mk_session=");
    expect(setCookie).toContain("HttpOnly");

    const me = await t.app.inject({
      method: "GET", url: "/api/v1/auth/me", headers: { cookie: s.cookie },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ user: { email: "alice@test.local" } });

    const out = await t.app.inject({
      method: "POST", url: "/api/v1/auth/logout", headers: await authHeaders(s),
    });
    expect(out.statusCode).toBe(200);

    const meAfter = await t.app.inject({
      method: "GET", url: "/api/v1/auth/me", headers: { cookie: s.cookie },
    });
    expect(meAfter.statusCode).toBe(401);
  });

  it("/me without a session is 401", async () => {
    const res = await t.app.inject({ method: "GET", url: "/api/v1/auth/me" });
    expect(res.statusCode).toBe(401);
  });

  it("mutating request without CSRF token is rejected (403)", async () => {
    await insertUser(t, { email: "root@test.local", isSuperAdmin: true });
    const s = await loginViaHttp(t, "root@test.local");
    const res = await t.app.inject({
      method: "POST", url: "/api/v1/admin/users",
      headers: { cookie: s.cookie }, // no x-csrf-token
      payload: { email: "x@test.local", displayName: "X", password: "test-password-123" },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("brute-force throttling", () => {
  it("blocks after 5 failures even with the correct password (429)", async () => {
    await insertUser(t, { email: "victim@test.local" });
    for (let i = 0; i < 5; i++) {
      const r = await t.app.inject({
        method: "POST", url: "/api/v1/auth/login",
        payload: { email: "victim@test.local", password: "bad-password-1" },
      });
      expect(r.statusCode).toBe(401);
    }
    const blocked = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "victim@test.local", password: "test-password-123" },
    });
    expect(blocked.statusCode).toBe(429);
  });
});

describe("MFA (TOTP + recovery codes)", () => {
  it("enrolment -> login requires MFA -> TOTP and recovery code both work, recovery single-use", async () => {
    await insertUser(t, { email: "mfa@test.local" });
    const s = await loginViaHttp(t, "mfa@test.local");

    const enrol = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/enrol", headers: await authHeaders(s),
    });
    expect(enrol.statusCode).toBe(200);
    const { secretBase32 } = enrol.json() as { secretBase32: string };
    const secretBytes = base32Decode(secretBase32);

    const confirmBad = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/enrol/confirm",
      headers: await authHeaders(s), payload: { code: "000000" },
    });
    expect(confirmBad.statusCode).toBe(400);

    const confirm = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/enrol/confirm",
      headers: await authHeaders(s), payload: { code: totpCode(secretBytes) },
    });
    expect(confirm.statusCode).toBe(200);
    const { recoveryCodes } = confirm.json() as { recoveryCodes: string[] };
    expect(recoveryCodes).toHaveLength(8);

    // Fresh login must now demand MFA and issue NO session cookie.
    const loginRes = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "mfa@test.local", password: "test-password-123" },
    });
    expect(loginRes.statusCode).toBe(200);
    const loginBody = loginRes.json() as { mfaRequired: boolean; mfaToken: string };
    expect(loginBody.mfaRequired).toBe(true);
    expect(JSON.stringify(loginRes.headers["set-cookie"] ?? "")).not.toContain("mk_session");

    const badMfa = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/verify",
      payload: { mfaToken: loginBody.mfaToken, code: "000000" },
    });
    expect(badMfa.statusCode).toBe(401);

    const goodMfa = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/verify",
      payload: { mfaToken: loginBody.mfaToken, code: totpCode(secretBytes) },
    });
    expect(goodMfa.statusCode).toBe(200);

    // Recovery code path (fresh challenge), then reuse must fail.
    const login2 = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "mfa@test.local", password: "test-password-123" },
    });
    const token2 = (login2.json() as { mfaToken: string }).mfaToken;
    const rec = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/verify",
      payload: { mfaToken: token2, code: recoveryCodes[0] },
    });
    expect(rec.statusCode).toBe(200);

    const login3 = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "mfa@test.local", password: "test-password-123" },
    });
    const token3 = (login3.json() as { mfaToken: string }).mfaToken;
    const reuse = await t.app.inject({
      method: "POST", url: "/api/v1/auth/mfa/verify",
      payload: { mfaToken: token3, code: recoveryCodes[0] },
    });
    expect(reuse.statusCode).toBe(401);
  });
});

describe("password reset", () => {
  it("request is generic for known+unknown emails; token works once and kills sessions", async () => {
    await insertUser(t, { email: "resetme@test.local" });
    const known = await t.app.inject({
      method: "POST", url: "/api/v1/auth/password-reset/request",
      payload: { email: "resetme@test.local" },
    });
    const unknown = await t.app.inject({
      method: "POST", url: "/api/v1/auth/password-reset/request",
      payload: { email: "nobody@test.local" },
    });
    expect(known.statusCode).toBe(200);
    expect(unknown.statusCode).toBe(200);
    expect(known.json()).toEqual(unknown.json());
    expect(t.capturedResets).toHaveLength(1);

    // Session opened before reset must die after confirm.
    const before = await loginViaHttp(t, "resetme@test.local");
    const { token } = t.capturedResets[0]!;
    const confirm = await t.app.inject({
      method: "POST", url: "/api/v1/auth/password-reset/confirm",
      payload: { token, newPassword: "brand-new-password-1" },
    });
    expect(confirm.statusCode).toBe(200);

    const meAfter = await t.app.inject({
      method: "GET", url: "/api/v1/auth/me", headers: { cookie: before.cookie },
    });
    expect(meAfter.statusCode).toBe(401);

    const reuse = await t.app.inject({
      method: "POST", url: "/api/v1/auth/password-reset/confirm",
      payload: { token, newPassword: "brand-new-password-2" },
    });
    expect(reuse.statusCode).toBe(400);

    const oldPw = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "resetme@test.local", password: "test-password-123" },
    });
    expect(oldPw.statusCode).toBe(401);
    const newPw = await t.app.inject({
      method: "POST", url: "/api/v1/auth/login",
      payload: { email: "resetme@test.local", password: "brand-new-password-1" },
    });
    expect(newPw.statusCode).toBe(200);
  });
});

describe("session revocation on disable", () => {
  it("disabling a user kills their session immediately", async () => {
    const root = await loginViaHttp(t, "root@test.local");
    const victim = await insertUser(t, { email: "disableme@test.local" });
    const vs = await loginViaHttp(t, "disableme@test.local");
    const patch = await t.app.inject({
      method: "PATCH", url: `/api/v1/admin/users/${victim.id}`,
      headers: await authHeaders(root), payload: { isActive: false },
    });
    expect(patch.statusCode).toBe(200);
    const me = await t.app.inject({
      method: "GET", url: "/api/v1/auth/me", headers: { cookie: vs.cookie },
    });
    expect(me.statusCode).toBe(401);
  });

  it("audit log records login + user disable (metadata redacted)", async () => {
    const rows = rowsOf<{ action: string; metadata_json: unknown }>(
      await t.db.execute(sql`select action, metadata_json from audit_logs order by created_at desc limit 20`),
    );
    const actions = rows.map((r) => r.action);
    expect(actions).toContain("auth.login");
    expect(actions).toContain("users.update");
    const allMeta = JSON.stringify(rows);
    expect(allMeta.toLowerCase()).not.toContain("test-password");
    // sanity: users table lookup by eq works (helper import exercised)
    const [u] = await t.db.select().from(schema.users).where(eq(schema.users.email, "alice@test.local"));
    expect(u?.email).toBe("alice@test.local");
  });
});
