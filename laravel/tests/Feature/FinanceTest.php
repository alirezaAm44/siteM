<?php
namespace Tests\Feature;

use App\Contracts\PaymentGateway;
use App\Models\Campaign;
use App\Models\CampaignTranslation;
use App\Models\Donation;
use App\Models\Expense;
use App\Models\FinancialAdjustment;
use App\Models\PermissionGrant;
use App\Models\User;
use App\Services\FinanceService;
use App\Services\Payments\HmacPaymentGateway;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FinanceTest extends TestCase
{
    use RefreshDatabase;

    private Campaign $campaign;
    private User $maker;
    private User $checker;

    protected function setUp(): void
    {
        parent::setUp();

        $this->campaign = Campaign::create([
            'slug' => 'test-campaign',
            'status' => 'published',
            'goal_amount_minor' => 100000000,
            'published_at' => now(),
        ]);
        CampaignTranslation::create([
            'campaign_id' => $this->campaign->id,
            'locale' => 'fa',
            'title' => 'پویش آزمایشی',
            'translation_status' => 'source',
        ]);

        $this->maker = User::factory()->create(['email' => 'maker@test.local']);
        $this->grant($this->maker, 'expenses', 'create');
        $this->grant($this->maker, 'expenses', 'read');
        $this->grant($this->maker, 'donations', 'read');
        $this->grant($this->maker, 'donations', 'create');

        $this->checker = User::factory()->create(['email' => 'checker@test.local']);
        $this->grant($this->checker, 'expenses', 'approve');
        $this->grant($this->checker, 'expenses', 'read');
    }

    private function grant(User $user, string $resource, string $action): void
    {
        PermissionGrant::create([
            'user_id' => $user->id,
            'resource' => $resource,
            'action' => $action,
            'scope_type' => 'global',
        ]);
    }

    public function test_balance_math(): void
    {
        Donation::create([
            'campaign_id' => $this->campaign->id,
            'amount_minor' => 1000000,
            'status' => 'successful',
            'method' => 'manual',
            'confirmed_at' => now(),
        ]);
        Donation::create([
            'campaign_id' => $this->campaign->id,
            'amount_minor' => 500000,
            'status' => 'pending',
            'method' => 'gateway',
        ]);
        FinancialAdjustment::create([
            'campaign_id' => $this->campaign->id,
            'amount_minor' => 200000,
            'reason' => 'Bank correction',
            'created_by' => $this->maker->id,
        ]);
        Expense::create([
            'campaign_id' => $this->campaign->id,
            'title' => 'Approved expense',
            'amount_minor' => 300000,
            'status' => 'approved',
            'created_by' => $this->maker->id,
        ]);
        Expense::create([
            'campaign_id' => $this->campaign->id,
            'title' => 'Pending expense',
            'amount_minor' => 999999,
            'status' => 'pending_approval',
            'created_by' => $this->maker->id,
        ]);

        $totals = app(FinanceService::class)->campaignTotals($this->campaign->id);
        $this->assertSame(1000000, $totals['donations_minor']);
        $this->assertSame(200000, $totals['adjustments_minor']);
        $this->assertSame(300000, $totals['expenses_minor']);
        $this->assertSame(900000, $totals['balance_minor']);
        $this->assertSame(1, $totals['donations_count']);
    }

    public function test_expense_maker_checker_over_http(): void
    {
        $this->actingAs($this->maker)->post('/admin/expenses', [
            'campaign_id' => $this->campaign->id,
            'title' => 'خرید اقلام',
            'amount_minor' => 250000,
        ])->assertRedirect(route('admin.expenses.index'));

        $expense = Expense::query()->firstOrFail();

        $this->actingAs($this->maker)->post('/admin/expenses/'.$expense->id.'/submit')
            ->assertRedirect();
        $this->assertSame('pending_approval', $expense->fresh()->status);

        // Maker cannot approve their own expense (no approve perm at all here,
        // and maker-checker would block anyway).
        $this->actingAs($this->maker)->post('/admin/expenses/'.$expense->id.'/approve')
            ->assertForbidden();

        $this->actingAs($this->checker)->post('/admin/expenses/'.$expense->id.'/approve')
            ->assertRedirect();
        $this->assertSame('approved', $expense->fresh()->status);
        $this->assertNotNull($expense->fresh()->approved_by);
    }

    public function test_self_approval_blocked_even_with_approve_permission(): void
    {
        $both = User::factory()->create();
        $this->grant($both, 'expenses', 'create');
        $this->grant($both, 'expenses', 'read');
        $this->grant($both, 'expenses', 'approve');

        $expense = Expense::create([
            'campaign_id' => $this->campaign->id,
            'title' => 'Self expense',
            'amount_minor' => 100000,
            'status' => 'pending_approval',
            'created_by' => $both->id,
            'submitted_by' => $both->id,
            'submitted_at' => now(),
        ]);

        $this->actingAs($both)->post('/admin/expenses/'.$expense->id.'/approve')
            ->assertForbidden();
        $this->assertSame('pending_approval', $expense->fresh()->status);
    }

    public function test_public_donate_pending_and_idempotent(): void
    {
        $this->post('/fa/campaigns/test-campaign/donate', [
            'amount_toman' => 5000,
            'donor_name' => 'حامی تست',
            'idempotency_key' => 'test-key-001',
        ])->assertRedirect();

        $donation = Donation::query()->where('idempotency_key', 'test-key-001')->firstOrFail();
        $this->assertSame('pending', $donation->status);
        $this->assertSame(50000, (int) $donation->amount_minor); // 5000 Toman → Rial
        $this->assertSame('gateway', $donation->method);

        // Retry with same key (different amount) must not duplicate.
        $this->post('/fa/campaigns/test-campaign/donate', [
            'amount_toman' => 9999,
            'idempotency_key' => 'test-key-001',
        ])->assertRedirect();

        $this->assertSame(1, Donation::query()->where('idempotency_key', 'test-key-001')->count());
        $this->assertSame(50000, (int) $donation->fresh()->amount_minor);
    }

    public function test_callback_without_gateway_never_succeeds(): void
    {
        $donation = Donation::create([
            'campaign_id' => $this->campaign->id,
            'amount_minor' => 50000,
            'status' => 'pending',
            'method' => 'gateway',
        ]);

        $this->postJson('/api/v1/payments/callback', [
            'order' => $donation->reference_code,
            'amount' => 50000,
            'status' => 'success',
            'signature' => 'fakesignature',
        ])->assertStatus(422);

        $this->assertNotSame('successful', $donation->fresh()->status);
    }

    public function test_hmac_gateway_verifies_and_replay_is_idempotent(): void
    {
        app()->instance(PaymentGateway::class, new HmacPaymentGateway(
            'https://gateway.test', 'MERCH1', 'test-secret'
        ));

        $response = $this->post('/fa/campaigns/test-campaign/donate', [
            'amount_toman' => 5000,
            'idempotency_key' => 'test-key-hmac',
        ]);
        $response->assertRedirect();
        $this->assertStringContainsString('gateway.test/pay', $response->headers->get('Location') ?? '');

        $donation = Donation::query()->where('idempotency_key', 'test-key-hmac')->firstOrFail();
        $canonical = implode('|', ['MERCH1', '50000', $donation->reference_code]);
        $payload = [
            'merchant' => 'MERCH1',
            'amount' => 50000,
            'order' => $donation->reference_code,
            'status' => 'success',
            'signature' => hash_hmac('sha256', $canonical, 'test-secret'),
        ];

        $this->postJson('/api/v1/payments/callback', $payload)->assertOk()->assertJson(['ok' => true]);
        $this->assertSame('successful', $donation->fresh()->status);
        $this->assertNotNull($donation->fresh()->confirmed_at);

        // Replay: still ok, amount counted exactly once.
        $this->postJson('/api/v1/payments/callback', $payload)->assertOk();
        $totals = app(FinanceService::class)->campaignTotals($this->campaign->id);
        $this->assertSame(50000, $totals['donations_minor']);

        // Tampered amount with old signature fails closed.
        $pending = Donation::create([
            'campaign_id' => $this->campaign->id,
            'amount_minor' => 70000,
            'status' => 'pending',
            'method' => 'gateway',
        ]);
        $this->postJson('/api/v1/payments/callback', [
            'merchant' => 'MERCH1',
            'amount' => 1,
            'order' => $pending->reference_code,
            'status' => 'success',
            'signature' => hash_hmac('sha256', implode('|', ['MERCH1', '70000', $pending->reference_code]), 'test-secret'),
        ])->assertStatus(422);
        $this->assertNotSame('successful', $pending->fresh()->status);
    }
}
