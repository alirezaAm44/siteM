import type { FastifyInstance, FastifyReply } from "fastify";
import { randomToken } from "../lib/tokens.js";
import { writeAudit } from "../lib/audit.js";
import {
  disableMfa,
  beginMfaEnrolment,
  confirmMfaEnrolment,
  confirmPasswordReset,
  login,
  requestPasswordReset,
  revokeSession,
  verifyMfaChallenge,
  type PasswordResetMailer,
} from "./auth.service.js";
import {
  CSRF_COOKIE,
  SESSION_COOKIE,
  clientIp,
  requireAuth,
  requireCsrf,
  type AuthDeps,
} from "./guards.js";
import { LoginThrottle } from "./throttle.js";

export interface AuthRouteDeps extends AuthDeps {
  throttle: LoginThrottle;
  mailer: PasswordResetMailer;
}

function setSessionCookies(
  reply: FastifyReply,
  deps: AuthDeps,
  token: string,
  expiresAt: Date,
): { csrfToken: string } {
  const csrfToken = randomToken(32);
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: deps.config.COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  reply.setCookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure: deps.config.COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return { csrfToken };
}

function clearCookies(reply: FastifyReply, deps: AuthDeps): void {
  reply.setCookie(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: deps.config.COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  reply.setCookie(CSRF_COOKIE, "", {
    httpOnly: false,
    secure: deps.config.COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

const loginBody = {
  type: "object",
  required: ["email", "password"],
  additionalProperties: false,
  properties: {
    email: { type: "string", format: "email", maxLength: 254 },
    password: { type: "string", minLength: 1, maxLength: 256 },
  },
} as const;

export function registerAuthRoutes(app: FastifyInstance, deps: AuthRouteDeps): void {
  const cfg = { sessionSecret: deps.config.SESSION_SECRET };

  app.get("/api/v1/auth/csrf", async (_req, reply) => {
    const csrfToken = randomToken(32);
    reply.setCookie(CSRF_COOKIE, csrfToken, {
      httpOnly: false,
      secure: deps.config.COOKIE_SECURE,
      sameSite: "lax",
      path: "/",
    });
    return { csrfToken };
  });

  app.post<{ Body: { email: string; password: string } }>(
    "/api/v1/auth/login",
    { schema: { body: loginBody } },
    async (request, reply) => {
      const result = await login(deps.db, cfg, deps.throttle, {
        email: request.body.email,
        password: request.body.password,
        ip: clientIp(request),
        userAgent: request.headers["user-agent"] ?? null,
      });
      if (result.status === "mfa_required") {
        return { mfaRequired: true, mfaToken: result.mfaToken };
      }
      const { csrfToken } = setSessionCookies(reply, deps, result.token, result.expiresAt);
      return {
        mfaRequired: false,
        csrfToken,
        user: {
          id: result.user.id,
          email: result.user.email,
          displayName: result.user.displayName,
          isSuperAdmin: result.user.isSuperAdmin,
          mfaEnabled: Boolean(result.user.mfaEnabledAt),
        },
      };
    },
  );

  app.post<{ Body: { mfaToken: string; code: string } }>(
    "/api/v1/auth/mfa/verify",
    {
      schema: {
        body: {
          type: "object",
          required: ["mfaToken", "code"],
          additionalProperties: false,
          properties: {
            mfaToken: { type: "string", minLength: 10, maxLength: 2048 },
            code: { type: "string", minLength: 6, maxLength: 64 },
          },
        },
      },
    },
    async (request, reply) => {
      const result = await verifyMfaChallenge(deps.db, cfg, {
        mfaToken: request.body.mfaToken,
        code: request.body.code,
        ip: clientIp(request),
        userAgent: request.headers["user-agent"] ?? null,
      });
      const { csrfToken } = setSessionCookies(reply, deps, result.token, result.expiresAt);
      return {
        csrfToken,
        user: {
          id: result.user.id,
          email: result.user.email,
          displayName: result.user.displayName,
          isSuperAdmin: result.user.isSuperAdmin,
        },
      };
    },
  );

  app.post(
    "/api/v1/auth/logout",
    { preHandler: [requireAuth, requireCsrf] },
    async (request, reply) => {
      if (request.authSessionId) {
        await revokeSession(deps.db, request.authSessionId);
        await writeAudit(deps.db, {
          actorUserId: request.authUser?.id ?? null,
          action: "auth.logout",
          resource: "users",
          resourceId: request.authUser?.id ?? null,
          ip: clientIp(request),
        }).catch(() => undefined);
      }
      clearCookies(reply, deps);
      return { ok: true };
    },
  );

  app.get("/api/v1/auth/me", { preHandler: [requireAuth] }, async (request) => {
    const u = request.authUser!;
    return {
      user: {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        isSuperAdmin: u.isSuperAdmin,
        isActive: u.isActive,
        mfaEnabled: Boolean(u.mfaEnabledAt),
        lastLoginAt: u.lastLoginAt,
      },
      grants: request.authGrants ?? [],
    };
  });

  app.post<{ Body: { email: string } }>(
    "/api/v1/auth/password-reset/request",
    {
      schema: {
        body: {
          type: "object",
          required: ["email"],
          additionalProperties: false,
          properties: { email: { type: "string", format: "email", maxLength: 254 } },
        },
      },
    },
    async (request) => {
      await requestPasswordReset(deps.db, request.body.email, deps.mailer);
      // Always generic — no account enumeration.
      return { ok: true };
    },
  );

  app.post<{ Body: { token: string; newPassword: string } }>(
    "/api/v1/auth/password-reset/confirm",
    {
      schema: {
        body: {
          type: "object",
          required: ["token", "newPassword"],
          additionalProperties: false,
          properties: {
            token: { type: "string", minLength: 10, maxLength: 512 },
            newPassword: { type: "string", minLength: 12, maxLength: 256 },
          },
        },
      },
    },
    async (request) => {
      await confirmPasswordReset(deps.db, request.body.token, request.body.newPassword);
      return { ok: true };
    },
  );

  app.post(
    "/api/v1/auth/mfa/enrol",
    { preHandler: [requireAuth, requireCsrf] },
    async (request) => {
      const u = request.authUser!;
      return beginMfaEnrolment(deps.db, cfg, u.id, u.email);
    },
  );

  app.post<{ Body: { code: string } }>(
    "/api/v1/auth/mfa/enrol/confirm",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object",
          required: ["code"],
          additionalProperties: false,
          properties: { code: { type: "string", minLength: 6, maxLength: 64 } },
        },
      },
    },
    async (request) => {
      const result = await confirmMfaEnrolment(
        deps.db,
        cfg,
        request.authUser!.id,
        request.body.code,
      );
      await writeAudit(deps.db, {
        actorUserId: request.authUser!.id,
        action: "auth.mfa_enrol",
        resource: "users",
        resourceId: request.authUser!.id,
        ip: clientIp(request),
      }).catch(() => undefined);
      return result; // recovery codes shown once, never stored in plaintext
    },
  );

  app.post<{ Body: { password: string; code: string } }>(
    "/api/v1/auth/mfa/disable",
    {
      preHandler: [requireAuth, requireCsrf],
      schema: {
        body: {
          type: "object",
          required: ["password", "code"],
          additionalProperties: false,
          properties: {
            password: { type: "string", minLength: 1, maxLength: 256 },
            code: { type: "string", minLength: 6, maxLength: 64 },
          },
        },
      },
    },
    async (request) => {
      await disableMfa(deps.db, cfg, request.authUser!.id, request.body);
      await writeAudit(deps.db, {
        actorUserId: request.authUser!.id,
        action: "auth.mfa_disable",
        resource: "users",
        resourceId: request.authUser!.id,
        ip: clientIp(request),
      }).catch(() => undefined);
      return { ok: true };
    },
  );
}

