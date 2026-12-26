import { eq } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { sha256Hex } from "../lib/tokens.js";
import { donations, paymentAttempts } from "../db/schema/finance.js";

/**
 * Payment subsystem (Phase 4, ADR-0006): provider interface ready for a
 * real gateway later; R1 ships NO gateway. Invariants implemented now:
 *  - frontend redirects/returns are NEVER proof of payment;
 *  - only server-side provider verification confirms a donation;
 *  - callbacks are idempotent (replay = no-op, detected via attempts);
 *  - transaction identifiers are unique (DB partial-unique index).
 */

export interface InitiateInput {
  donationId: string;
  amountMinor: bigint;
  currency: string;
  idempotencyKey: string;
}

export interface InitiateResult {
  providerRef: string;
  redirectUrl?: string;
}

export interface VerifiedCallback {
  providerRef: string;
  success: boolean;
  transactionId?: string;
  idempotencyKey: string;
}

export interface PaymentProvider {
  readonly name: string;
  initiate(input: InitiateInput): Promise<InitiateResult>;
  /** Must throw on bad signature/format. Never trust browser payloads. */
  verifyCallback(rawPayload: unknown): Promise<VerifiedCallback>;
}

export class UnconfiguredPaymentProvider implements PaymentProvider {
  readonly name = "unconfigured";
  async initiate(): Promise<InitiateResult> {
    throw new ApiError("CONFLICT", "Payment gateway is not configured in this release.");
  }
  async verifyCallback(): Promise<VerifiedCallback> {
    throw new ApiError("CONFLICT", "Payment gateway is not configured in this release.");
  }
}

export interface CallbackResult {
  donationId: string;
  status: string;
  duplicate: boolean;
}

/**
 * Handle a provider callback idempotently.
 * Flow: verify (provider) → find/create attempt by idempotency key →
 * already-verified attempt returns the recorded outcome unchanged →
 * success confirms the pending donation exactly once.
 */
export async function handlePaymentCallback(
  db: Database,
  provider: PaymentProvider,
  rawPayload: unknown,
): Promise<CallbackResult> {
  const verified = await provider.verifyCallback(rawPayload);
  const rawHash = sha256Hex(JSON.stringify(rawPayload ?? {}));

  const [existing] = await db
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.idempotencyKey, verified.idempotencyKey))
    .limit(1);

  if (existing && existing.state === "verified") {
    const [d] = await db.select().from(donations).where(eq(donations.id, existing.donationId!)).limit(1);
    return { donationId: existing.donationId!, status: d?.status ?? "confirmed", duplicate: true };
  }

  // Resolve donation: attempts created at initiate-time carry donationId;
  // callbacks also carry providerRef which initiate() stored.
  let donationId = existing?.donationId ?? null;
  const [byRef] = await db
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.providerRef, verified.providerRef))
    .limit(1);
  if (!donationId && byRef?.donationId) donationId = byRef.donationId;
  if (!donationId) {
    throw new ApiError("NOT_FOUND", "No payment initiation found for this callback.");
  }

  const [donation] = await db.select().from(donations).where(eq(donations.id, donationId)).limit(1);
  if (!donation) throw new ApiError("NOT_FOUND", "Donation not found.");

  const attemptId = existing?.id;
  if (verified.success) {
    if (donation.status === "pending") {
      await db.update(donations).set({
        status: "confirmed",
        confirmedAt: new Date(),
        transactionId: verified.transactionId ?? verified.providerRef,
        settlementStatus: "settled",
        settledAt: new Date(),
      }).where(eq(donations.id, donationId));
    }
    if (attemptId) {
      await db.update(paymentAttempts).set({ state: "verified", rawCallbackHash: rawHash }).where(eq(paymentAttempts.id, attemptId));
    } else {
      await db.insert(paymentAttempts).values({
        donationId, provider: provider.name, providerRef: verified.providerRef,
        idempotencyKey: verified.idempotencyKey, state: "verified", rawCallbackHash: rawHash,
      });
    }
    return { donationId, status: "confirmed", duplicate: false };
  }

  if (attemptId) {
    await db.update(paymentAttempts).set({ state: "failed", rawCallbackHash: rawHash }).where(eq(paymentAttempts.id, attemptId));
  } else {
    await db.insert(paymentAttempts).values({
      donationId, provider: provider.name, providerRef: verified.providerRef,
      idempotencyKey: verified.idempotencyKey, state: "failed", rawCallbackHash: rawHash,
    });
  }
  if (donation.status === "pending") {
    await db.update(donations).set({ status: "failed" }).where(eq(donations.id, donationId));
  }
  return { donationId, status: "failed", duplicate: false };
}

export async function recordInitiation(
  db: Database,
  provider: PaymentProvider,
  input: InitiateInput & { providerRef: string },
): Promise<void> {
  await db.insert(paymentAttempts).values({
    donationId: input.donationId,
    provider: provider.name,
    providerRef: input.providerRef,
    idempotencyKey: input.idempotencyKey,
    state: "initiated",
  });
}

