import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config/env.js";

const VALID = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/miandar_test",
  SESSION_SECRET: "x".repeat(40),
};

describe("loadConfig (fail-fast, no secret leakage)", () => {
  it("parses a minimal valid environment with safe defaults", () => {
    const cfg = loadConfig({ ...VALID });
    expect(cfg.NODE_ENV).toBe("development");
    expect(cfg.PORT_API).toBe(4000);
    expect(cfg.PAYMENTS_ENABLED).toBe(false);
    expect(cfg.COOKIE_SECURE).toBe(false);
    expect(cfg.REDIS_URL).toBeUndefined();
  });

  it("throws ConfigError naming missing variables", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    try {
      loadConfig({});
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      const msg = (err as Error).message;
      expect(msg).toContain("DATABASE_URL");
      expect(msg).toContain("SESSION_SECRET");
    }
  });

  it("rejects a boolean given as 'yes' and names the variable", () => {
    expect(() => loadConfig({ ...VALID, COOKIE_SECURE: "yes" })).toThrow(
      /COOKIE_SECURE/,
    );
  });

  it("rejects a too-short SESSION_SECRET without echoing its value", () => {
    const secret = "s3cr3t-short-value";
    try {
      loadConfig({ ...VALID, SESSION_SECRET: secret });
      expect.unreachable();
    } catch (err) {
      expect((err as Error).message).not.toContain(secret);
    }
  });

  it("rejects a non-postgres DATABASE_URL", () => {
    expect(() =>
      loadConfig({ ...VALID, DATABASE_URL: "mysql://localhost/db" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("parses explicit booleans and port", () => {
    const cfg = loadConfig({
      ...VALID,
      NODE_ENV: "production",
      PORT_API: "8080",
      COOKIE_SECURE: "true",
      PAYMENTS_ENABLED: "true",
    });
    expect(cfg.NODE_ENV).toBe("production");
    expect(cfg.PORT_API).toBe(8080);
    expect(cfg.COOKIE_SECURE).toBe(true);
    expect(cfg.PAYMENTS_ENABLED).toBe(true);
  });
});
