<?php
namespace Tests\Feature;

use App\Contracts\Translator;
use App\Models\Campaign;
use App\Models\CampaignTranslation;
use App\Models\PermissionGrant;
use App\Models\TranslationJob;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TranslationJobTest extends TestCase
{
    use RefreshDatabase;

    private User $editor;
    private Campaign $campaign;

    protected function setUp(): void
    {
        parent::setUp();

        $this->editor = User::factory()->create();
        PermissionGrant::create([
            'user_id' => $this->editor->id,
            'resource' => 'translations',
            'action' => 'update',
            'scope_type' => 'global',
        ]);

        $this->campaign = Campaign::create(['slug' => 'translatable', 'status' => 'draft']);
        CampaignTranslation::create([
            'campaign_id' => $this->campaign->id,
            'locale' => 'fa',
            'title' => 'عنوان فارسی',
            'short_description' => 'توضیح کوتاه',
            'translation_status' => 'source',
        ]);
    }

    public function test_job_fails_loudly_when_provider_not_configured(): void
    {
        $this->actingAs($this->editor)->post('/admin/translations', [
            'entity_type' => 'campaign',
            'entity_id' => $this->campaign->id,
            'target_locale' => 'en',
        ])->assertRedirect(route('admin.translations.index'));

        $job = TranslationJob::query()->latest('id')->firstOrFail();
        $this->assertSame('failed', $job->status);
        $this->assertStringContainsString('not configured', (string) $job->error);
        // No translation row was invented.
        $this->assertNull($this->campaign->fresh()->translationFor('en'));
    }

    public function test_fake_translator_draft_review_then_apply(): void
    {
        $fake = new class implements Translator {
            public function name(): string
            {
                return 'fake-test';
            }
            public function translate(string $text, string $sourceLocale, string $targetLocale): string
            {
                return '['.strtoupper($targetLocale).'] '.$text;
            }
        };
        app()->instance(Translator::class, $fake);

        $this->actingAs($this->editor)->post('/admin/translations', [
            'entity_type' => 'campaign',
            'entity_id' => $this->campaign->id,
            'target_locale' => 'en',
        ])->assertRedirect(route('admin.translations.index'));

        $job = TranslationJob::query()->latest('id')->firstOrFail();
        $this->assertSame('draft', $job->status);
        $this->assertStringContainsString('[EN] عنوان فارسی', (string) ($job->translated_payload['title'] ?? ''));

        // Draft machine translations are NOT public yet.
        $this->assertNull($this->campaign->fresh()->localizedTranslation('en')?->title === '[EN] عنوان فارسی' ? $this->campaign : null);

        $this->actingAs($this->editor)->post('/admin/translations/'.$job->id.'/approve')
            ->assertRedirect();

        $this->assertSame('applied', $job->fresh()->status);
        $row = $this->campaign->fresh()->translationFor('en');
        $this->assertNotNull($row);
        $this->assertSame('machine_reviewed', $row->translation_status);
        $this->assertStringContainsString('[EN] عنوان فارسی', (string) $row->title);
    }

    public function test_locked_manual_row_requires_force_permission(): void
    {
        CampaignTranslation::create([
            'campaign_id' => $this->campaign->id,
            'locale' => 'ar',
            'title' => 'عنوان عربي يدوي',
            'translation_status' => 'manual',
            'is_manual_locked' => true,
        ]);

        // Without force: validation error.
        $this->actingAs($this->editor)->post('/admin/translations', [
            'entity_type' => 'campaign',
            'entity_id' => $this->campaign->id,
            'target_locale' => 'ar',
        ])->assertSessionHasErrors();

        // With force but without translations:force_overwrite_manual: 403.
        $this->actingAs($this->editor)->post('/admin/translations', [
            'entity_type' => 'campaign',
            'entity_id' => $this->campaign->id,
            'target_locale' => 'ar',
            'force_overwrite' => '1',
        ])->assertForbidden();
    }
}
