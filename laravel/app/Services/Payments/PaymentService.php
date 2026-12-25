<?php
namespace App\Services\Payments;

use App\Contracts\PaymentGateway;
use App\Models\Donation;
use App\Models\PaymentAttempt;
use App\Services\AuditService;
use App\Services\FinanceService;

class PaymentService
{
    public function __construct(
        private readonly PaymentGateway $gateway,
        private readonly FinanceService $finance,
        private readonly AuditService $audit,
    ) {
    }

    public function gateway(): PaymentGateway
    {
        return $this->gateway;
    }

    public function isConfigured(): bool
    {
        return !$this->gateway instanceof NullPaymentGateway;
    }

    /**
     * Start a gateway payment for a pending donation.
     * Returns the redirect URL (may be null for server-to-server flows).
     */
    public function start(Donation $donation): ?string
    {
        $url = $this->gateway->initiate($donation);
        PaymentAttempt::create([
            'donation_id' => $donation->id,
            'provider' => $this->gateway->name(),
            'amount_minor' => $donation->amount_minor,
            'reference' => $donation->reference_code,
            'status' => PaymentAttempt::STATUS_INITIATED,
            'response_payload' => ['initiate_url_present' => $url !== null],
        ]);
        $this->audit->log('donation.gateway_initiated', Donation::class, $donation->id, [
            'provider' => $this->gateway->name(),
            'amount_minor' => $donation->amount_minor,
        ], (int) $donation->campaign_id);
        return $url;
    }

    /**
     * Handle a gateway callback payload (POST from acquirer or signed return).
     * Verification is mandatory: signature (inside verify), reference lookup,
     * and amount equality with the stored donation.
     *
     * @return array{ok:bool,message:string,donation:?Donation}
     */
    public function handleCallback(array $payload): array
    {
        $reference = $payload['order'] ?? ($payload['reference'] ?? null);
        if (!is_string($reference) || $reference === '') {
            return ['ok' => false, 'message' => 'Missing payment reference.', 'donation' => null];
        }
        $donation = Donation::query()->where('reference_code', $reference)->first();
        if (!$donation) {
            return ['ok' => false, 'message' => 'Unknown payment reference.', 'donation' => null];
        }
        $result = $this->gateway->verify($payload);
        if (!$result->success) {
            $this->finance->markDonationFailed($donation, $this->gateway->name(), $payload);
            return ['ok' => false, 'message' => $result->message !== '' ? $result->message : 'Payment verification failed.', 'donation' => $donation];
        }
        if ($result->amountMinor !== null && $result->amountMinor !== (int) $donation->amount_minor) {
            $this->finance->markDonationFailed($donation, $this->gateway->name(), $payload);
            return ['ok' => false, 'message' => 'Amount mismatch.', 'donation' => $donation];
        }
        $updated = $this->finance->markDonationSuccessful(
            $donation,
            $result->reference ?? $reference,
            $this->gateway->name(),
            $payload
        );
        return ['ok' => true, 'message' => 'Payment verified.', 'donation' => $updated];
    }
}
