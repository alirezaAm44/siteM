<?php
namespace App\Contracts;

use App\Models\Donation;
use App\Support\GatewayVerification;

/**
 * Payment gateway contract.
 *
 * Security rules (parity with the original payments module):
 *  - A donation is marked successful ONLY after verify() succeeds on
 *    server-side checked data (signature + amount + reference).
 *  - The browser returning from the gateway page proves NOTHING by itself.
 */
interface PaymentGateway
{
    public function name(): string;

    /** Begin payment. Returns a redirect URL, or null for server-to-server flows. */
    public function initiate(Donation $donation): ?string;

    /** Verify a callback/return payload. Must fail closed on any doubt. */
    public function verify(array $payload): GatewayVerification;

    public function verifySignature(array $payload, ?string $signature): bool;
}
