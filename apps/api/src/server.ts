import Fastify, { type FastifyInstance } from "fastify";
import { loadConfig, type AppConfig } from "./config/env.js";
import { createDb } from "./db/client.js";
import { createRedisPing } from "./db/redis.js";
import { registerHealthRoutes } from "./health/routes.js";
import { registerErrorHandler } from "./lib/errors.js";

/**
 * API server factory (Phase 1: platform foundation only — health + errors).
 * Domain routes (auth, campaigns, finance, CMS) arrive in Phases 2–5 and
 * register here. `buildApp` takes injectable dependency pings so tests can
 * exercise readiness semantics without a live PostgreSQL/Redis.
 */

export interface BuildAppOptions {
  config?: AppConfig;
  pingDb?: () => Promise<void>;
  pingRedis?: (() => Promise<void>) | undefined;
  logger?: boolean | object;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const logger =
    options.logger ??
    ({
      level: options.config?.LOG_LEVEL ?? "info",
      // SECURITY.md §8: never log credentials, cookies, or donor PII.
      redact: {
        paths: [
          "req.headers.cookie",
          "req.headers.authorization",
          "req.body.password",
          "req.body.donorPhone",
          "req.body.donor_phone",
          "res.headers['set-cookie']",
        ],
        censor: "[REDACTED]",
      },
    } satisfies object);

  const app = Fastify({ logger });

  registerErrorHandler(app);

  const pingDb =
    options.pingDb ??
    (async (): Promise<void> => {
      throw new Error("pingDb not configured");
    });

  registerHealthRoutes(app, { pingDb, pingRedis: options.pingRedis });
  return app;
}

async function start(): Promise<void> {
  const config = loadConfig();
  const handle = createDb(config.DATABASE_URL);
  const app = buildApp({
    config,
    pingDb: handle.pingDb,
    pingRedis: createRedisPing(config.REDIS_URL),
  });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting down");
    await app.close().catch(() => undefined);
    await handle.close().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  await app.listen({ port: config.PORT_API, host: "0.0.0.0" });
  app.log.info(
    { port: config.PORT_API, env: config.NODE_ENV },
    "api listening",
  );
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === `file://${process.argv[1]}`;

if (invokedDirectly) {
  start().catch((err: unknown) => {
    // ConfigError messages contain variable names only — safe to print.
    console.error(err instanceof Error ? err.message : "failed to start api");
    process.exit(1);
  });
}
