/**
 * Login brute-force throttling (Phase 2).
 * Process-local counters keyed by email+IP. Phase 8 note: for multi-instance
 * deployments move counters to Redis (same interface); single-VPS R1 is one
 * API process, so in-memory is correct and dependency-free. Every attempt is
 * also persisted to `login_attempts` for audit/forensics.
 */

interface Bucket {
  failures: number;
  lockUntil: number;
  windowStart: number;
}

export class LoginThrottle {
  private readonly buckets = new Map<string, Bucket>();
  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 15 * 60_000,
    private readonly lockMs = 15 * 60_000,
  ) {}

  private key(email: string, ip: string): string {
    return `${email.toLowerCase()}|${ip}`;
  }

  /** Throws nothing: returns true when the attempt must be blocked (429). */
  isBlocked(email: string, ip: string, now = Date.now()): boolean {
    const b = this.buckets.get(this.key(email, ip));
    if (!b) return false;
    if (now < b.lockUntil) return true;
    if (now - b.windowStart > this.windowMs) {
      this.buckets.delete(this.key(email, ip));
      return false;
    }
    return false;
  }

  recordFailure(email: string, ip: string, now = Date.now()): void {
    const key = this.key(email, ip);
    const existing = this.buckets.get(key);
    if (!existing || now - existing.windowStart > this.windowMs) {
      this.buckets.set(key, { failures: 1, lockUntil: 0, windowStart: now });
      return;
    }
    existing.failures += 1;
    if (existing.failures >= this.maxFailures) {
      existing.lockUntil = now + this.lockMs;
    }
  }

  recordSuccess(email: string, ip: string): void {
    this.buckets.delete(this.key(email, ip));
  }
}
