<?php
namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignTranslation;
use App\Models\Category;
use App\Models\ContentPage;
use App\Models\NewsPost;
use App\Models\NewsTranslation;
use App\Models\PageTranslation;
use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicSiteTest extends TestCase
{
    use RefreshDatabase;

    private Campaign $campaign;
    private Campaign $draft;

    protected function setUp(): void
    {
        parent::setUp();

        Setting::create(['key' => 'siteName', 'value' => ['fa' => 'میاندار', 'en' => 'Miandar', 'ar' => 'مياندار'], 'is_public' => true]);
        Setting::create(['key' => 'tagline', 'value' => ['fa' => 'همراه شما در کارهای خیر'], 'is_public' => true]);

        $category = Category::create(['slug' => 'livelihood', 'name_fa' => 'معیشت']);

        $this->campaign = Campaign::create([
            'category_id' => $category->id,
            'slug' => 'winter-support',
            'status' => 'published',
            'featured' => true,
            'goal_amount_minor' => 1000000,
            'published_at' => now(),
        ]);
        CampaignTranslation::create([
            'campaign_id' => $this->campaign->id,
            'locale' => 'fa',
            'title' => 'پویش حمایت زمستانی',
            'short_description' => 'بسته معیشتی خانواده‌ها',
            'description' => '<p>توضیح پویش</p>',
            'translation_status' => 'source',
        ]);

        $this->draft = Campaign::create([
            'slug' => 'draft-one',
            'status' => 'draft',
        ]);
        CampaignTranslation::create([
            'campaign_id' => $this->draft->id,
            'locale' => 'fa',
            'title' => 'پویش پیش‌نویس',
            'translation_status' => 'source',
        ]);

        $news = NewsPost::create([
            'slug' => 'hello-news',
            'status' => 'published',
            'published_at' => now(),
        ]);
        NewsTranslation::create([
            'news_post_id' => $news->id,
            'locale' => 'fa',
            'title' => 'خبر نمونه',
            'body' => '<p>متن خبر</p>',
            'translation_status' => 'source',
        ]);

        $page = ContentPage::create(['slug' => 'about', 'status' => 'published']);
        PageTranslation::create([
            'content_page_id' => $page->id,
            'locale' => 'fa',
            'title' => 'درباره ما',
            'body' => '<p>درباره میاندار</p>',
            'translation_status' => 'source',
        ]);
    }

    public function test_root_redirects_to_default_locale(): void
    {
        $this->get('/')->assertRedirect('/fa');
    }

    public function test_home_renders_published_campaign(): void
    {
        $this->get('/fa')->assertOk()->assertSee('پویش حمایت زمستانی');
        $this->get('/fa')->assertDontSee('پویش پیش‌نویس');
    }

    public function test_english_falls_back_to_source_translation(): void
    {
        $this->get('/en')->assertOk()->assertSee('پویش حمایت زمستانی');
    }

    public function test_campaign_list_detail_and_draft_404(): void
    {
        $this->get('/fa/campaigns')->assertOk()->assertSee('پویش حمایت زمستانی');
        $this->get('/fa/campaigns/winter-support')->assertOk()->assertSee('مبلغ حمایت');
        $this->get('/fa/campaigns/draft-one')->assertNotFound();
        $this->get('/fa/campaigns/does-not-exist')->assertNotFound();
    }

    public function test_news_page_and_about_render(): void
    {
        $this->get('/fa/news')->assertOk()->assertSee('خبر نمونه');
        $this->get('/fa/news/hello-news')->assertOk()->assertSee('متن خبر');
        $this->get('/fa/pages/about')->assertOk()->assertSee('درباره میاندار');
        $this->get('/fa/pages/missing')->assertNotFound();
    }

    public function test_search_finds_campaign(): void
    {
        $this->get('/fa/search?q='.urlencode('زمستانی'))->assertOk()->assertSee('پویش حمایت زمستانی');
    }

    public function test_contact_form_validation_and_store(): void
    {
        $this->post('/fa/contact', [
            'name' => 'تست',
            'email' => 'a@b.test',
            'message' => 'short',
        ])->assertSessionHasErrors('message');

        $this->post('/fa/contact', [
            'name' => 'بازدیدکننده',
            'email' => 'visitor@test.local',
            'subject' => 'سلام',
            'message' => 'این یک پیام آزمایشی به اندازه کافی طولانی است.',
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseHas('contact_messages', ['email' => 'visitor@test.local']);
    }

    public function test_honeypot_discards_bot_submission(): void
    {
        $this->post('/fa/contact', [
            'name' => 'Bot',
            'email' => 'bot@test.local',
            'message' => 'این یک پیام آزمایشی به اندازه کافی طولانی است.',
            'website' => 'http://spam.test',
        ]);
        $this->assertDatabaseMissing('contact_messages', ['email' => 'bot@test.local']);
    }
}
