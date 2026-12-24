import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { randomToken, sha256Hex, signPayload, verifySignedPayload } from "../lib/tokens.js";
import { writeAudit } from "../lib/audit.js";
import {
  loginAttempts,
  mfaRecoveryCodes,
  passwordResets,
  sessions,
  users,
} from "../db/schema/identity.js";
import { assertPasswordStrength, hashPassword, verifyPassword } from "./passwords.js";
import { LoginThrottle } from "./throttle.js";
import {
  buildOtpAuthUrl,
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
  verifyTotp,
} from "./totp.js";

/**
 * Authentication service (Phase 2): Argon2id login, revocable DB sessions,
 * TOTP MFA + recovery codes, password-reset architecture.
 * Generic login errors (no user enumeration). Mail delivery is injected:
 * the default mailer used in production start() logs the event WITHOUT the
 * token (no mail provider configured yet — OQ tracked in SECURITY.md);
 * tests inject a capturing mailer and use the issued token end-to-end.
 */

export type PasswordResetMailer = (
  email: string,
  rawToken: string,
) => Promise<void>;

export const SESSION_ABSOLUTE_TTL_MS = 12 * 60 * 60 * 1000;
export const SESSION_IDLE_TTL_MS = 8 * 60 * 60 * 1000;
export const MFA_CHALLENGE_TTL_SECONDS = 5 * 60;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export interface SessionUser {
  user: typeof users.$inferSelect;
  sessionId: string;
  expiresAt: Date;
}

interface SessionConfig {
  sessionSecret: string;
}

async function recordAttempt(
  db: Database,
  email: string,
  ip: string | null,
  success: boolean,
): Promise<void> {
  await db.insert(loginAttempts).values({ email, ip, success });
}

export async function createSession(
  db: Database,
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null },
): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_ABSOLUTE_TTL_MS);
  const [row] = await db
    .insert(sessions)
    .values({
      userId,
      tokenHash: sha256Hex(token),
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      expiresAt,
    })
    .returning({ id: sessions.id });
  return { token, sessionId: row!.id, expiresAt };
}

export async function resolveSession(
  db: Database,
  rawToken: string | undefined,
): Promise<SessionUser | null> {
  if (!rawToken) return null;
  const [row] = await db
    .select({ s: sessions, u: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, sha256Hex(rawToken)))
    .limit(1);
  if (!row) return null;
  const { s, u } = row;
  if (s.revokedAt) return null;
  if (!u.isActive) return null;
  const now = Date.now();
  if (s.expiresAt.getTime() <= now) return null;
  if (s.lastUsedAt.getTime() + SESSION_IDLE_TTL_MS <= now) return null;
  // Touch last-used (throttled to once a minute) for idle-expiry tracking.
  if (now - s.lastUsedAt.getTime() > 60_000) {
    await db
      .update(sessions)
      .set({ lastUsedAt: new Date(now) })
      .where(eq(sessions.id, s.id));
  }
  return { user: u, sessionId: s.id, expiresAt: s.expiresAt };
}

export async function revokeSession(db: Database, sessionId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

export async function revokeAllUserSessions(
  db: Database,
  userId: string,
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

export type LoginResult =
  | { status: "ok"; user: typeof users.$inferSelect; token: string; expiresAt: Date }
  | { status: "mfa_required"; mfaToken: string };

export async function login(
  db: Database,
  cfg: SessionConfig,
  throttle: LoginThrottle,
  input: { email: string; password: string; ip: string; userAgent?: string | null },
): Promise<LoginResult> {
  const email = input.email.trim().toLowerCase();
  if (throttle.isBlocked(email, input.ip)) {
    throw new ApiError("RATE_LIMITED", "Too many failed attempts. Try again later.");
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const fail = async (): Promise<never> => {
    throttle.recordFailure(email, input.ip);
    await recordAttempt(db, email, input.ip, false);
    throw new ApiError("UNAUTHENTICATED", "Invalid email or password.");
  };

  if (!user || !user.isActive) return fail();
  const { valid, needsRehash } = await verifyPassword(user.passwordHash, input.password);
  if (!valid) return fail();

  throttle.recordSuccess(email, input.ip);
  await recordAttempt(db, email, input.ip, true);
  await db
    .update(users)
    .set({
      lastLoginAt: new Date(),
      failedLoginCount: 0,
      ...(needsRehash
        ? { passwordHash: await hashPassword(input.password) }
        : {}),
    })
    .where(eq(users.id, user.id));

  if (user.mfaEnabledAt && user.mfaSecretEnc) {
    const mfaToken = signPayload(
      {
        sub: user.id,
        purpose: "mfa",
        exp: Math.floor(Date.now() / 1000) + MFA_CHALLENGE_TTL_SECONDS,
      },
      cfg.sessionSecret,
    );
    return { status: "mfa_required", mfaToken };
  }

  const session = await createSession(db, user.id, {
    ip: input.ip,
    userAgent: input.userAgent ?? null,
  });
  await writeAudit(db, {
    actorUserId: user.id,
    action: "auth.login",
    resource: "users",
    resourceId: user.id,
    ip: input.ip,
  }).catch(() => undefined);
  return {
    status: "ok",
    user,
    token: session.token,
    expiresAt: session.expiresAt,
  };
}

export async function verifyMfaChallenge(
  db: Database,
  cfg: SessionConfig,
  input: { mfaToken: string; code: string; ip: string; userAgent?: string | null },
): Promise<{ user: typeof users.$inferSelect; token: string; expiresAt: Date }> {
  const payload = verifySignedPayload<{ sub: string; purpose: string; exp: number }>(
    input.mfaToken,
    cfg.sessionSecret,
  );
  if (!payload || payload.purpose !== "mfa") {
    throw new ApiError("UNAUTHENTICATED", "MFA challenge expired or invalid.");
  }
  const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
  if (!user || !user.isActive || !user.mfaSecretEnc || !user.mfaEnabledAt) {
    throw new ApiError("UNAUTHENTICATED", "MFA challenge expired or invalid.");
  }

  const code = input.code.trim();
  let ok = false;

  // Recovery code path (single-use, hashed at rest) — checked first so a
  // reused code is consumed-aware, then TOTP.
  const codeHash = sha256Hex(code.toLowerCase());
  const [recovery] = await db
    .select()
    .from(mfaRecoveryCodes)
    .where(
      and(
        eq(mfaRecoveryCodes.userId, user.id),
        eq(mfaRecoveryCodes.codeHash, codeHash),
        isNull(mfaRecoveryCodes.usedAt),
      ),
    )
    .limit(1);
  if (recovery) {
    await db
      .update(mfaRecoveryCodes)
      .set({ usedAt: new Date() })
      .where(eq(mfaRecoveryCodes.id, recovery.id));
    ok = true;
  } else {
    const secret = decryptSecret(user.mfaSecretEnc, cfg.sessionSecret);
    ok = verifyTotp(secret, code);
  }

  if (!ok) {
    throw new ApiError("UNAUTHENTICATED", "Invalid MFA code.");
  }

  const session = await createSession(db, user.id, {
    ip: input.ip,
    userAgent: input.userAgent ?? null,
  });
  await writeAudit(db, {
    actorUserId: user.id,
    action: "auth.mfa_verify",
    resource: "users",
    resourceId: user.id,
    ip: input.ip,
  }).catch(() => undefined);
  return { user, token: session.token, expiresAt: session.expiresAt };
}

/* ------------------------------- MFA enrolment -------------------------- */

export async function beginMfaEnrolment(
  db: Database,
  cfg: SessionConfig,
  userId: string,
  email: string,
): Promise<{ secretBase32: string; otpauthUrl: string }> {
  const { bytes, base32 } = generateTotpSecret();
  await db
    .update(users)
    .set({ mfaSecretEnc: encryptSecret(bytes, cfg.sessionSecret) })
    .where(eq(users.id, userId));
  return { secretBase32: base32, otpauthUrl: buildOtpAuthUrl(base32, email) };
}

export async function confirmMfaEnrolment(
  db: Database,
  cfg: SessionConfig,
  userId: string,
  code: string,
): Promise<{ recoveryCodes: string[] }> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user?.mfaSecretEnc) {
    throw new ApiError("VALIDATION", "Start MFA enrolment first.");
  }
  const secret = decryptSecret(user.mfaSecretEnc, cfg.sessionSecret);
  if (!verifyTotp(secret, code)) {
    throw new ApiError("VALIDATION", "Invalid MFA code.");
  }

  const recoveryCodes: string[] = [];
  await db.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
  for (let i = 0; i < 8; i++) {
    const plain = randomToken(6).toLowerCase();
    recoveryCodes.push(plain);
    await db.insert(mfaRecoveryCodes).values({
      userId,
      codeHash: sha256Hex(plain),
    });
  }
  await db
    .update(users)
    .set({ mfaEnabledAt: new Date() })
    .where(eq(users.id, userId));
  return { recoveryCodes };
}

export async function disableMfa(
  db: Database,
  cfg: SessionConfig,
  userId: string,
  input: { password: string; code: string },
): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !user.mfaSecretEnc) {
    throw new ApiError("VALIDATION", "MFA is not enabled.");
  }
  const { valid } = await verifyPassword(user.passwordHash, input.password);
  if (!valid) throw new ApiError("UNAUTHENTICATED", "Invalid password.");
  const secret = decryptSecret(user.mfaSecretEnc, cfg.sessionSecret);
  if (!verifyTotp(secret, input.code)) {
    throw new ApiError("VALIDATION", "Invalid MFA code.");
  }
  await db.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
  await db
    .update(users)
    .set({ mfaSecretEnc: null, mfaEnabledAt: null })
    .where(eq(users.id, userId));
}

/* ------------------------------ Password reset -------------------------- */

export async function requestPasswordReset(
  db: Database,
  emailRaw: string,
  deliver: PasswordResetMailer,
): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !user.isActive) return; // caller always answers generically
  const rawToken = randomToken(32);
  await db.insert(passwordResets).values({
    userId: user.id,
    tokenHash: sha256Hex(rawToken),
    expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
  });
  await deliver(email, rawToken);
}

export async function confirmPasswordReset(
  db: Database,
  rawToken: string,
  newPassword: string,
): Promise<void> {
  if (newPassword.length < 12) {
    throw new ApiError("VALIDATION", "Password must be at least 12 characters.");
  }
  const [row] = await db
    .select()
    .from(passwordResets)
    .where(eq(passwordResets.tokenHash, sha256Hex(rawToken)))
    .limit(1);
  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
    throw new ApiError("VALIDATION", "Reset token is invalid or expired.");
  }
  assertPasswordStrength(newPassword);
  await db
    .update(passwordResets)
    .set({ usedAt: new Date() })
    .where(eq(passwordResets.id, row.id));
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(newPassword) })
    .where(eq(users.id, row.userId));
  // A reset must kill existing sessions (compromise containment).
  await revokeAllUserSessions(db, row.userId);
}
