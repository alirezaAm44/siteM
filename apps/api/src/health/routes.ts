import type { FastifyInstance } from "fastify";
import { SERVICE_NAME } from "@miandar/shared";

/**
 * Platform health endpoints (ARCHITECTURE.md §8, Phase 1):
 *  - GET /health/live  — process is up (no dependency checks)
 *  - GET /health/ready — DB (required) and Redis (when configured) reachable
 * Readiness leaks no connection details: bodies contain only ok/down states.
 */

export interface HealthDeps {
  pingDb: () => Promise<void>;
  pingRedis?: (() => Promise<void>) | undefined;
  /** Timeout per dependency check, ms. Default 2000. */
  timeoutMs?: number;
}

async function withTimeout(p: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function registerHealthRoutes(app: FastifyInstance, deps: HealthDeps): void {
  const timeoutMs = deps.timeoutMs ?? 2000;

  app.get("/health/live", async () => ({
    status: "ok",
    service: SERVICE_NAME,
  }));

  app.get("/health/ready", async (_request, reply) => {
    const checks: Record<string, "ok" | "down"> = {};

    try {
      await withTimeout(deps.pingDb(), timeoutMs);
      checks.db = "ok";
    } catch {
      checks.db = "down";
    }

    if (deps.pingRedis) {
      try {
        await withTimeout(deps.pingRedis(), timeoutMs);
        checks.redis = "ok";
      } catch {
        checks.redis = "down";
      }
    }

    const ready = checks.db === "ok" && checks.redis !== "down";
    return reply.status(ready ? 200 : 503).send({
      status: ready ? "ready" : "not_ready",
      service: SERVICE_NAME,
      checks,
    });
  });
}
