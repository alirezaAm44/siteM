<?php
namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Donation;
use App\Services\AuditService;
use App\Services\Payments\PaymentService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class DonateController extends Controller
{
    public function __construct(
        private readonly PaymentService $payments,
        private readonly AuditService $audit,
    ) {
    }

    public function store(Request $request, string $locale, string $slug): RedirectResponse
    {
        $data = $request->validate([
            'amount_toman' => ['nullable', 'integer', 'min:100'],
            'amount_minor' => ['nullable', 'integer', 'min:1000'],
            'donor_name' => ['nullable', 'string', 'max:120'],
            'donor_phone' => ['nullable', 'string', 'max:30'],
            'donor_email' => ['nullable', 'email', 'max:255'],
            'idempotency_key' => ['required', 'string', 'max:80'],
            'is_anonymous' => ['nullable', 'boolean'],
        ]);

        if (empty($data['amount_minor']) && !empty($data['amount_toman'])) {
            $data['amount_minor'] = (int) $data['amount_toman'] * 10; // 1 Toman = 10 Rials
        }
        if (empty($data['amount_minor']) || (int) $data['amount_minor'] < 1000) {
            throw ValidationException::withMessages([
                'amount_toman' => ['The amount is required (minimum 1000 Rials / 100 Tomans).'],
            ]);
        }

        $campaign = Campaign::query()->published()->where('slug', $slug)->firstOrFail();

        // Idempotency: a retried submit returns the original donation.
        $existing = Donation::query()
            ->where('idempotency_key', $data['idempotency_key'])
            ->first();
        if ($existing !== null) {
            return redirect()->route('public.donate.status', [
                'locale' => $locale,
                'reference' => $existing->reference_code,
            ]);
        }

        $donation = Donation::create([
            'campaign_id' => $campaign->id,
            'donor_name' => $data['donor_name'] ?? null,
            'donor_phone' => $data['donor_phone'] ?? null,
            'donor_email' => $data['donor_email'] ?? null,
            'amount_minor' => (int) $data['amount_minor'],
            'currency' => $campaign->currency,
            'method' => Donation::METHOD_GATEWAY,
            'status' => Donation::STATUS_PENDING,
            'idempotency_key' => $data['idempotency_key'],
            'is_anonymous' => $request->boolean('is_anonymous'),
        ]);

        $this->audit->logAs(null, 'donation.gateway_created', [
            'amount_minor' => $donation->amount_minor,
            'reference_code' => $donation->reference_code,
        ], (int) $campaign->id);

        if ($this->payments->isConfigured()) {
            $url = $this->payments->start($donation);
            if ($url !== null) {
                return redirect()->away($url);
            }
        }

        return redirect()->route('public.donate.status', [
            'locale' => $locale,
            'reference' => $donation->reference_code,
        ]);
    }

    /**
     * Browser return target. NEVER marks a payment successful by itself:
     * only a verified server-side callback (PaymentService::handleCallback)
     * can do that. This page merely reflects the current stored status.
     */
    public function status(string $locale, string $reference): View
    {
        $donation = Donation::query()
            ->where('reference_code', $reference)
            ->with('campaign')
            ->firstOrFail();

        return view('public.donate-status', [
            'donation' => $donation,
            'gatewayConfigured' => $this->payments->isConfigured(),
        ]);
    }
}
