<?php
namespace Tests\Unit;

use App\Models\Campaign;
use App\Models\CampaignSeries;
use App\Models\PermissionGrant;
use App\Models\User;
use App\Services\PermissionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PermissionServiceTest extends TestCase
{
    use RefreshDatabase;

    private PermissionService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new PermissionService();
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
        $user->unsetRelation('permissionGrants');
    }

    public function test_deny_by_default(): void
    {
        $user = User::factory()->create();
        $this->assertFalse($this->service->allowsAnyScope($user, 'donations', 'read'));
        $this->assertSame([], $this->service->scopedCampaignIds($user, 'donations', 'read'));
    }

    public function test_global_grant_covers_everything(): void
    {
        $user = User::factory()->create();
        $this->grant($user, 'donations', 'read', 'global');
        $this->assertTrue($this->service->allowsAnyScope($user, 'donations', 'read'));
        $this->assertNull($this->service->scopedCampaignIds($user, 'donations', 'read'));
    }

    public function test_series_grant_covers_child_campaign(): void
    {
        $user = User::factory()->create();
        $series = CampaignSeries::create([
            'slug' => 'winter-series',
            'name_fa' => 'سری آزمایشی',
        ]);
        $campaign = Campaign::create([
            'series_id' => $series->id,
            'slug' => 'scoped-one',
            'status' => 'draft',
        ]);
        $this->grant($user, 'campaigns', 'update', 'series', $series->id);
        $this->assertTrue($this->service->allowsForCampaign($user, 'campaigns', 'update', $campaign));
        $this->assertFalse($this->service->allowsForCampaign($user, 'campaigns', 'publish', $campaign));
        $this->assertSame([$campaign->id], $this->service->scopedCampaignIds($user, 'campaigns', 'update'));
    }

    public function test_campaign_grant_is_exact(): void
    {
        $user = User::factory()->create();
        $first = Campaign::create(['slug' => 'one', 'status' => 'draft']);
        $second = Campaign::create(['slug' => 'two', 'status' => 'draft']);
        $this->grant($user, 'campaigns', 'read', 'campaign', $first->id);
        $this->assertTrue($this->service->allowsForCampaign($user, 'campaigns', 'read', $first));
        $this->assertFalse($this->service->allowsForCampaign($user, 'campaigns', 'read', $second));
    }
}
