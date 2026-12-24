import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import { loadConfig, type AppConfig } from "./config/env.js";
import { createDb } from "./db/client.js";
import { createRedisPing } from "./db/redis.js";
import { registerHealthRoutes } from "./health/routes.js";
import { registerErrorHandler } from "./lib/errors.js";
import type { Database } from "./db/client.js";
import { registerAuthRoutes } from "./identity/auth.routes.js";
import type { PasswordResetMailer } from "./identity/auth.service.js";
import { registerUserRoutes } from "./identity/users.routes.js";
import { registerDashboardRoutes } from "./admin/dashboard.routes.js";
import { registerCampaignRoutes } from "./campaigns/campaigns.routes.js";
import { UnconfiguredTranslator, type MachineTranslator } from "./i18n/translator.js";
import { registerFinanceRoutes } from "./finance/finance.routes.js";
import { UnconfiguredPaymentProvider, type PaymentProvider } from "./finance/payments.js";
import { MAX_UPLOAD_BYTES } from "./media/media.service.js";
import { registerMediaRoutes } from "./media/media.routes.js";
import { registerCmsRoutes } from "./cms/cms.routes.js";
import { startScheduler } from "./lib/scheduler.js";
import { attachAuth } from "./identity/guards.js";
import { LoginThrottle } from "./identity/throttle.js";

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
  /** When provided, auth/user/dashboard routes are registered (Phase 2). */
  db?: Database;
  throttle?: LoginThrottle;
  mailer?: PasswordResetMailer;
  translator?: MachineTranslator;
  provider?: PaymentProvider;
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

  // Phase 8: baseline response hardening for every API response.
  // (Public *media* streaming sets its own long-lived cache headers and
  // private document downloads set no-store explicitly; both are
  // preserved because existing headers are never overwritten.)
  app.addHook("onSend", async (request, reply) => {
    if (!reply.hasHeader("x-content-type-options")) {
      reply.header("x-content-type-options", "nosniff");
    }
    if (!reply.hasHeader("referrer-policy")) {
      reply.header("referrer-policy", "no-referrer");
    }
    const url = request.url;
    const sensitive =
      url.startsWith("/api/v1/admin") ||
      url.startsWith("/api/v1/auth") ||
      url.startsWith("/api/v1/payments");
    if (sensitive && !reply.hasHeader("cache-control")) {
      reply.header("cache-control", "no-store");
    }
  });

  const pingDb =
    options.pingDb ??
    (async (): Promise<void> => {
      throw new Error("pingDb not configured");
    });

  registerHealthRoutes(app, { pingDb, pingRedis: options.pingRedis });

  if (options.db) {
    const config = options.config ?? loadConfig();
    void app.register(cookie);
    attachAuth(app as never, { db: options.db, config });
    const mailer: PasswordResetMailer =
      options.mailer ??
      (async (email) => {
        // No mail provider configured yet (SECURITY.md): never log the token.
        app.log.warn({ email }, "password-reset requested; mailer not configured");
      });
    registerAuthRoutes(app, {
      db: options.db,
      config,
      throttle: options.throttle ?? new LoginThrottle(),
      mailer,
    });
    registerUserRoutes(app, { db: options.db, config });
    registerDashboardRoutes(app, { db: options.db, config });
    void app.register(multipart, {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    });
    registerFinanceRoutes(app, {
      db: options.db,
      config,
      mediaRoots: {
        publicRoot: config.MEDIA_ROOT_PUBLIC,
        privateRoot: config.MEDIA_ROOT_PRIVATE,
      },
      provider: options.provider ?? new UnconfiguredPaymentProvider(),
    });
    registerMediaRoutes(app, {
      db: options.db,
      config,
      mediaRoots: {
        publicRoot: config.MEDIA_ROOT_PUBLIC,
        privateRoot: config.MEDIA_ROOT_PRIVATE,
      },
    });
    registerCmsRoutes(app, { db: options.db, config });
    registerCampaignRoutes(app, {
      db: options.db,
      config,
      // R1: no MT provider is wired (OQ-03). Swap this one line when chosen.
      translator: options.translator ?? new UnconfiguredTranslator(),
    });
  }
  return app;
}

async function start(): Promise<void> {
  const config = loadConfig();
  const handle = createDb(config.DATABASE_URL);
  const app = buildApp({
    config,
    pingDb: handle.pingDb,
    pingRedis: createRedisPing(config.REDIS_URL),
    db: handle.db,
    throttle: new LoginThrottle(),
  });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting down");
    await app.close().catch(() => undefined);
    await handle.close().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  const stopScheduler = startScheduler(handle.db, (msg, meta) => {
    app.log.info(meta ?? {}, msg);
  });
  app.addHook("onClose", async () => stopScheduler());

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
