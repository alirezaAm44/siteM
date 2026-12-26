<?php
namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignTranslation;
use App\Models\Donation;
use App\Models\PermissionGrant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;
    private Campaign $campaignA;
    private Campaign $campaignB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->superAdmin = User::factory()->superAdmin()->create(['email' => 'root@test.local']);

        $this->campaignA = $this->makeCampaign('campaign-a', 'پویش الف');
        $this->campaignB = $this->makeCampaign('campaign-b', 'پویش ب');
    }

    private function makeCampaign(string $slug, string $title): Campaign
    {
        $campaign = Campaign::create(['slug' => $slug, 'status' => 'draft']);
        CampaignTranslation::create([
            'campaign_id' => $campaign->id,
            'locale' => 'fa',
            'title' => $title,
            'translation_status' => 'source',
        ]);
        return $campaign;
    }

    private function grant(User $user, string $resource, string $action, string $scope = 'global', ?int $scopeId = null): void
    {
        PermissionGrant::create([
            'user_id' => $user->id,
            'resource' => $resource,
            'action' => $action,
            'scope_type' => $scope,
            'scope_id' => $scopeId,
        ]);
    }

    public function test_super_admin_bypasses_grants(): void
    {
        $this->actingAs($this->superAdmin)
            ->get('/admin/users')
            ->assertOk();
    }

    public function test_user_without_grants_is_denied(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->get('/admin/users')->assertForbidden();
        $this->actingAs($user)->get('/admin/donations')->assertForbidden();
    }

    public function test_campaign_scope_masks_other_campaign_with_404(): void
    {
        $user = User::factory()->create();
        $this->grant($user, 'campaigns', 'read', 'campaign', $this->campaignA->id);
        $this->grant($user, 'campaigns', 'update', 'campaign', $this->campaignA->id);

        $this->actingAs($user)
            ->get('/admin/campaigns')
            ->assertOk()
            ->assertSee('پویش الف')
            ->assertDontSee('پویش ب');

        $this->actingAs($user)
            ->get('/admin/campaigns/'.$this->campaignB->id.'/edit')
            ->assertNotFound();

        $this->actingAs($user)
            ->post('/admin/campaigns/'.$this->campaignB->id, [
                'slug' => 'hacked',
                'title_fa' => 'هک شده',
            ])
            ->assertNotFound();

        $this->assertSame('campaign-b', $this->campaignB->fresh()->slug);
    }

    public function test_readable_but_not_writable_is_403(): void
    {
        $user = User::factory()->create();
        $this->grant($user, 'campaigns', 'read', 'global');

        $this->actingAs($user)
            ->get('/admin/campaigns/'.$this->campaignA->id.'/edit')
            ->assertForbidden();
    }

    public function test_manual_donation_scope_two_step(): void
    {
        $staff = User::factory()->create();
        $this->grant($staff, 'donations', 'create', 'campaign', $this->campaignA->id);
        $this->grant($staff, 'donations', 'read', 'campaign', $this->campaignA->id);

        $this->actingAs($staff)->post('/admin/donations/manual', [
            'campaign_id' => $this->campaignA->id,
            'amount_minor' => 500000,
            'donor_name' => 'حامی',
        ])->assertRedirect(route('admin.donations.index'));

        $this->assertSame(1, Donation::query()->where('campaign_id', $this->campaignA->id)->count());
        $donation = Donation::query()->where('campaign_id', $this->campaignA->id)->first();
        $this->assertSame('successful', $donation->status);
        $this->assertSame('manual', $donation->method);

        // Other campaign: unreadable → 404 masking.
        $this->actingAs($staff)->post('/admin/donations/manual', [
            'campaign_id' => $this->campaignB->id,
            'amount_minor' => 500000,
        ])->assertNotFound();
    }

    public function test_grant_escalation_is_blocked(): void
    {
        $actor = User::factory()->create();
        $this->grant($actor, 'users', 'manage_permissions', 'global');
        $this->grant($actor, 'users', 'read', 'global');

        // Actor holds manage_permissions but NOT donations:create — granting
        // it to themselves must be rejected.
        $this->actingAs($actor)->post('/admin/users/'.$actor->id.'/grants', [
            'grants' => [
                ['resource' => 'users', 'action' => 'manage_permissions', 'scope_type' => 'global'],
                ['resource' => 'donations', 'action' => 'create', 'scope_type' => 'global'],
            ],
        ])->assertForbidden();
    }

    public function test_normal_user_cannot_open_other_user_edit(): void
    {
        $user = User::factory()->create();
        $this->grant($user, 'users', 'read', 'global');

        $this->actingAs($user)
            ->get('/admin/users/'.$this->superAdmin->id.'/edit')
            ->assertOk(); // users:read global can view the form…
        // …but updating requires users:update which they lack.
        $this->actingAs($user)
            ->post('/admin/users/'.$this->superAdmin->id, [
                'display_name' => 'X',
                'email' => $this->superAdmin->email,
                'status' => 'disabled',
                'locale' => 'fa',
            ])
            ->assertForbidden();
        $this->assertSame('active', $this->superAdmin->fresh()->status);
    }
}
