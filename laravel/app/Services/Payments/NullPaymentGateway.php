<?php
namespace App\Services\Payments;

use App\Contracts\PaymentGateway;
use App\Models\Donation;
use App\Support\GatewayVerification;

/**
 * Default driver when no gateway is configured.
 * Initiation is a no-op and verification ALWAYS fails closed, so the
 * system can never fabricate a successful online payment.
 */
class NullPaymentGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'null';
    }

    public function initiate(Donation $donation): ?string
    {
        return null;
    }

    public function verify(array $payload): GatewayVerification
    {
        return GatewayVerification::failed('Payment gateway is not configured.');
    }

    public function verifySignature(array $payload, ?string $signature): bool
    {
        return false;
    }
}
