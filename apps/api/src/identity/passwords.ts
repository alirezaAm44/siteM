import * as argon2 from "argon2";
import { ARGON2_OPTIONS } from "../db/seed.js";

/**
 * Password hashing (Phase 2). Argon2id with the OWASP-baseline parameters
 * defined centrally in db/seed.ts so seed and login can never drift.
 * `needsRehash` lets login transparently upgrade hashes if params rise.
 */
export { ARGON2_OPTIONS };

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  hash: string,
  password: string,
): Promise<{ valid: boolean; needsRehash: boolean }> {
  try {
    const valid = await argon2.verify(hash, password);
    return { valid, needsRehash: valid && argon2.needsRehash(hash, ARGON2_OPTIONS) };
  } catch {
    return { valid: false, needsRehash: false };
  }
}

export function assertPasswordStrength(password: string): void {
  if (password.length < 12) {
    throw new Error("password must be at least 12 characters");
  }
}
