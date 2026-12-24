import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * TOTP (RFC 6238) + encrypted-at-rest secrets (Phase 2, SECURITY.md §3).
 * Implemented directly on node:crypto — no extra dependency, fully testable.
 * MFA policy (who must enrol) is OQ-05; mechanism is policy-independent.
 */

const B32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32 encode (no padding). */
export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, "").replace(/\s/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("invalid base32 character");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): { bytes: Buffer; base32: string } {
  const bytes = randomBytes(20);
  return { bytes, base32: base32Encode(bytes) };
}

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", secret).update(msg).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const binary =
    (((mac[offset]! & 0x7f) << 24) |
      ((mac[offset + 1]! & 0xff) << 16) |
      ((mac[offset + 2]! & 0xff) << 8) |
      (mac[offset + 3]! & 0xff)) >>>
    0;
  return String(binary % 10 ** digits).padStart(digits, "0");
}

export function totpCode(secret: Buffer, atMs = Date.now(), stepSeconds = 30): string {
  return hotp(secret, Math.floor(atMs / 1000 / stepSeconds));
}

/** Constant-time-ish verification allowing ±1 time step (clock skew). */
export function verifyTotp(
  secret: Buffer,
  code: string,
  atMs = Date.now(),
  stepSeconds = 30,
): boolean {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  const counter = Math.floor(atMs / 1000 / stepSeconds);
  for (const offset of [-1, 0, 1]) {
    const candidate = hotp(secret, counter + offset);
    const a = Buffer.from(candidate);
    const b = Buffer.from(clean);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

export function buildOtpAuthUrl(secretBase32: string, email: string): string {
  const label = encodeURIComponent(`Miandar Khedmat:${email}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer: "Miandar Khedmat",
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/* --- AES-256-GCM encryption of the TOTP secret at rest ------------------ */

function masterKey(masterSecret: string): Buffer {
  return createHash("sha256").update(masterSecret).digest();
}

export function encryptSecret(plain: Buffer, masterSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(masterSecret), iv);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

export function decryptSecret(stored: string, masterSecret: string): Buffer {
  const raw = Buffer.from(stored, "base64url");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const enc = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", masterKey(masterSecret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]);
}
