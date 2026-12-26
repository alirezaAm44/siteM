import { createClient } from "redis";

/**
 * Optional Redis readiness ping (ADR-0010: Redis is acceleration, not record).
 * Returns undefined when REDIS_URL is unset, so the API can run DB-only in
 * minimal dev setups. The client is created lazily and never throws at
 * construction time; failures surface only as a failed readiness check.
 */
export type RedisPing = () => Promise<void>;

export function createRedisPing(redisUrl: string | undefined): RedisPing | undefined {
  if (!redisUrl) return undefined;

  let client: ReturnType<typeof createClient> | undefined;
  const getClient = () => {
    if (!client) {
      client = createClient({
        url: redisUrl,
        socket: { connectTimeout: 2000, reconnectStrategy: false },
      });
      // Avoid unhandled 'error' events crashing the process (Phase 1:
      // readiness is the only consumer; Phase 2 adds real usage).
      client.on("error", () => undefined);
    }
    return client;
  };

  return async (): Promise<void> => {
    const c = getClient();
    if (!c.isOpen) await c.connect();
    await c.ping();
  };
}
