import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/server.js";

const okPing = async (): Promise<void> => undefined;
const failingPing = async (): Promise<void> => {
  throw new Error("connect ECONNREFUSED secret-db-host:5432");
};

describe("health endpoints (Phase 1 platform)", () => {
  it("GET /health/live is ok without touching dependencies", async () => {
    const app = buildApp({ logger: false, pingDb: failingPing });
    const res = await app.inject({ method: "GET", url: "/health/live" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "ok" });
    await app.close();
  });

  it("GET /health/ready is 200 with db+redis ok", async () => {
    const app = buildApp({ logger: false, pingDb: okPing, pingRedis: okPing });
    const res = await app.inject({ method: "GET", url: "/health/ready" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: "ready",
      checks: { db: "ok", redis: "ok" },
    });
    await app.close();
  });

  it("GET /health/ready is 503 when db is down and leaks no internals", async () => {
    const app = buildApp({ logger: false, pingDb: failingPing });
    const res = await app.inject({ method: "GET", url: "/health/ready" });
    expect(res.statusCode).toBe(503);
    const body = res.json() as { status: string; checks: Record<string, string> };
    expect(body.status).toBe("not_ready");
    expect(body.checks.db).toBe("down");
    expect(res.payload).not.toContain("secret-db-host");
    await app.close();
  });

  it("Phase 8: responses carry baseline security headers", async () => {
    const app = buildApp({ logger: false, pingDb: okPing });
    const res = await app.inject({ method: "GET", url: "/health/live" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    await app.close();
  });

  it("unknown routes use the standard error envelope", async () => {
    const app = buildApp({ logger: false, pingDb: okPing });
    const res = await app.inject({ method: "GET", url: "/no-such-route" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
    await app.close();
  });
});

afterAll(() => {
  // buildApp instances are closed per-test; nothing global to tear down.
});
