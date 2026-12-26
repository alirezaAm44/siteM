<?php
namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignTranslation;
use App\Models\MediaAsset;
use App\Models\NewsPost;
use App\Models\PermissionGrant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class XssAndPublicApiTest extends TestCase
{
    use RefreshDatabase;

    private function grant(User $user, string $resource, string $action): void
    {
        PermissionGrant::create([
            'user_id' => $user->id,
            'resource' => $resource,
            'action' => $action,
            'scope_type' => 'global',
        ]);
    }

    public function test_stored_xss_is_sanitised_on_write(): void
    {
        $editor = User::factory()->create();
        $this->grant($editor, 'news', 'create');
        $this->grant($editor, 'news', 'read');
        $this->grant($editor, 'news', 'update');
        $this->grant($editor, 'news', 'publish');

        $this->actingAs($editor)->post('/admin/news', [
            'slug' => 'xss-test',
            'title_fa' => 'خبر آزمایشی',
            'body_fa' => '<script>alert(1)</script><p onclick="alert(2)">متن امن</p><img src=x onerror="alert(3)"><a href="javascript:alert(4)">link</a>',
        ])->assertRedirect(route('admin.news.index'));

        $this->actingAs($editor)->post('/admin/news/'.NewsPost::query()->firstOrFail()->id.'/publish');

        $stored = NewsPost::query()->with('translations')->firstOrFail()->translationFor('fa');
        $this->assertStringNotContainsString('<script', (string) $stored->body);
        $this->assertStringNotContainsString('onerror', (string) $stored->body);
        $this->assertStringNotContainsString('javascript:', (string) $stored->body);
        $this->assertStringContainsString('متن امن', (string) $stored->body);

        $response = $this->get('/fa/news/xss-test');
        $response->assertOk();
        $this->assertStringNotContainsString('<script>alert', $response->getContent());
    }

    public function test_reflected_xss_in_search_is_escaped(): void
    {
        $response = $this->get('/fa/search?q='.urlencode('<script>alert(9)</script>'));
        $response->assertOk();
        $this->assertStringNotContainsString('<script>alert(9)', $response->getContent());
    }

    public function test_sql_injection_probe_returns_empty_not_dump(): void
    {
        Campaign::create(['slug' => 'probe', 'status' => 'published', 'published_at' => now()]);
        CampaignTranslation::create([
            'campaign_id' => Campaign::query()->where('slug', 'probe')->firstOrFail()->id,
            'locale' => 'fa',
            'title' => 'عنوان عادی',
            'translation_status' => 'source',
        ]);

        $response = $this->get('/fa/search?q='.urlencode("' OR '1'='1"));
        $response->assertOk();

        $api = $this->getJson('/api/v1/public/campaigns?q='.urlencode("' OR 1=1 --"));
        $api->assertOk();
        $this->assertSame(0, $api->json('meta.total'));
    }

    public function test_public_api_shape_and_media_card(): void
    {
        $campaign = Campaign::create(['slug' => 'api-campaign', 'status' => 'published', 'published_at' => now()]);
        CampaignTranslation::create([
            'campaign_id' => $campaign->id,
            'locale' => 'fa',
            'title' => 'پویش API',
            'translation_status' => 'source',
        ]);

        $this->getJson('/api/v1/public/stats')
            ->assertOk()
            ->assertJsonStructure(['data' => ['campaigns', 'donations_count']]);

        $this->getJson('/api/v1/public/campaigns')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'api-campaign');

        $this->getJson('/api/v1/public/campaigns/missing-slug')
            ->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND');

        $media = MediaAsset::create([
            'visibility' => 'public',
            'disk' => 'public_media',
            'path' => 'public/test.png',
            'mime' => 'image/png',
            'size_bytes' => 100,
        ]);
        $this->getJson('/api/v1/public/media/'.$media->uuid.'/card')
            ->assertOk()
            ->assertJsonPath('data.uuid', $media->uuid);

        // Malformed id: clean 404, never a 500 (audit F-01).
        $this->getJson('/api/v1/public/media/abc/card')->assertNotFound();
        $this->getJson('/api/v1/public/media/00000000-0000-0000-0000-000000000000/card')
            ->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND');
    }
}
