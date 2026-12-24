import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../config/env.js";
import type { Database } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { timingSafeStringEqual } from "../lib/tokens.js";
import type { Grant } from "../permissions/engine.js";
import { loadGrants } from "../permissions/engine.js";
import { resolveSession, type SessionUser } from "./auth.service.js";

/**
 * Fastify guards (Phase 2): session authentication, CSRF double-submit,
 * and request augmentation with the caller's grants. Register via
 * `registerAuth(app, deps)` — routes then use `preHandler: [requireAuth]`.
 */

export const SESSION_COOKIE = "mk_session";
export const CSRF_COOKIE = "mk_csrf";
export const CSRF_HEADER = "x-csrf-token";

export interface AuthDeps {
  db: Database;
  config: AppConfig;
}

declare module "fastify" {
  interface FastifyRequest {
    authUser?: SessionUser["user"];
    authSessionId?: string;
    authGrants?: Grant[];
  }
}

export function readCookie(request: FastifyRequest, name: string): string | undefined {
  return request.cookies?.[name];
}

export async function requireAuth(request: FastifyRequest): Promise<void> {
  const deps = (request.server as unknown as { __authDeps?: AuthDeps }).__authDeps;
  if (!deps) throw new ApiError("INTERNAL", "Auth not configured");
  const resolved = await resolveSession(
    deps.db,
    readCookie(request, SESSION_COOKIE),
  );
  if (!resolved) {
    throw new ApiError("UNAUTHENTICATED", "Authentication required.");
  }
  request.authUser = resolved.user;
  request.authSessionId = resolved.sessionId;
  request.authGrants = await loadGrants(deps.db, resolved.user.id);
}

export function attachAuth(app: { __authDeps?: AuthDeps }, deps: AuthDeps): void {
  app.__authDeps = deps;
}

/** CSRF: mutating requests must echo the mk_csrf cookie in x-csrf-token. */
export async function requireCsrf(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const cookie = readCookie(request, CSRF_COOKIE);
  const header = request.headers[CSRF_HEADER];
  const headerValue = Array.isArray(header) ? header[0] : header;
  if (!cookie || !headerValue || !timingSafeStringEqual(cookie, headerValue)) {
    throw new ApiError("FORBIDDEN", "Missing or invalid CSRF token.");
  }
}

export function clientIp(request: FastifyRequest): string {
  // Behind Nginx, Fastify trustProxy is enabled in server.ts; req.ip is set.
  return request.ip || "unknown";
}

export function requireSuperOrPermitted(
  request: FastifyRequest,
  resource: string,
  action: string,
): void {
  const user = request.authUser;
  const grants = request.authGrants ?? [];
  if (!user) throw new ApiError("UNAUTHENTICATED", "Authentication required.");
  if (user.isSuperAdmin) return;
  const ok = grants.some(
    (g) => g.resource === resource && g.action === action && g.scopeType === "global",
  );
  if (!ok) {
    throw new ApiError("FORBIDDEN", `Missing permission: ${resource}:${action}`);
  }
}
