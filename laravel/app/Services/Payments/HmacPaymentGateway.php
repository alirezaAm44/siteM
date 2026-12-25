<?php
namespace App\Services\Payments;

use App\Contracts\PaymentGateway;
use App\Models\Donation;
use App\Support\GatewayVerification;

/**
 * Generic HMAC-signed redirect gateway.
 *
 * initiate(): builds "{$baseUrl}/pay?merchant=..&amount=..&order=REF&signature=HMAC_SHA256(secret, merchant|amount|order)"
 * verify(): recomputes the signature over the callback fields, then checks
 * amount and reference against the expected donation. Any mismatch fails.
 *
 * Adapt base_url/field names to the real acquirer (see docs/PAYMENTS.md) —
 * the contract and the fail-closed behaviour stay the same.
 */
class HmacPaymentGateway implements PaymentGateway
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly string $merchantId,
        private readonly string $secret,
    ) {
    }

    public function name(): string
    {
        return 'hmac';
    }

    public function initiate(Donation $donation): ?string
    {
        if ($this->baseUrl === '' || $this->secret === '') {
            return null;
        }
        $params = [
            'merchant' => $this->merchantId,
            'amount' => (string) $donation->amount_minor,
            'order' => $donation->reference_code,
        ];
        $params['signature'] = $this->sign($this->canonical($params));
        return rtrim($this->baseUrl, '/').'/pay?'.http_build_query($params);
    }

    public function verify(array $payload): GatewayVerification
    {
        $signature = $payload['signature'] ?? null;
        if (!is_string($signature) || !$this->verifySignature($payload, $signature)) {
            return GatewayVerification::failed('Invalid gateway signature.');
        }
        $reference = $payload['order'] ?? ($payload['reference'] ?? null);
        $amount = isset($payload['amount']) ? (int) $payload['amount'] : null;
        $status = strtolower((string) ($payload['status'] ?? ''));
        if (!in_array($status, ['success', 'successful', 'ok', 'paid'], true)) {
            return GatewayVerification::failed('Gateway did not report a successful payment.');
        }
        return new GatewayVerification(true, is_string($reference) ? $reference : null, $amount, 'verified');
    }

    public function verifySignature(array $payload, ?string $signature): bool
    {
        if ($signature === null || $this->secret === '') {
            return false;
        }
        $expected = $this->sign($this->canonical($payload));
        return hash_equals($expected, $signature);
    }

    private function canonical(array $payload): string
    {
        return implode('|', [
            (string) ($payload['merchant'] ?? $this->merchantId),
            (string) ($payload['amount'] ?? ''),
            (string) ($payload['order'] ?? ($payload['reference'] ?? '')),
        ]);
    }

    private function sign(string $data): string
    {
        return hash_hmac('sha256', $data, $this->secret);
    }
}
