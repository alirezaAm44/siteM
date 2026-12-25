<?php
namespace Database\Seeders;

use App\Models\Category;
use App\Models\ContentPage;
use App\Models\PageTranslation;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->seedSettings();
        $this->seedCategories();
        $this->seedAboutPage();
        $this->seedAdminFromEnv();

        if (env('SEED_DEMO_CONTENT') === true || env('SEED_DEMO_CONTENT') === 'true') {
            $this->call(DemoContentSeeder::class);
        }
    }

    private function seedSettings(): void
    {
        $defaults = [
            'siteName' => ['fa' => 'میاندار', 'en' => 'Miandar', 'ar' => 'مياندار'],
            'tagline' => [
                'fa' => 'همراه شما در کارهای خیر',
                'en' => 'Your partner in doing good',
                'ar' => 'شريكك في الخير',
            ],
            'heroSlogan' => [
                'fa' => 'دست در دست هم، برای فردایی روشن‌تر',
                'en' => 'Hand in hand, for a brighter tomorrow',
                'ar' => 'يداً بيد، من أجل غدٍ أكثر إشراقاً',
            ],
            'contactEmail' => 'info@example.com',
            'contactPhone' => '',
            'address' => [
                'fa' => '',
                'en' => '',
                'ar' => '',
            ],
            'socialLinks' => [],
        ];
        foreach ($defaults as $key => $value) {
            Setting::firstOrCreate(['key' => $key], [
                'value' => $value,
                'is_public' => true,
            ]);
        }
    }

    private function seedCategories(): void
    {
        $categories = [
            ['slug' => 'livelihood', 'name_fa' => 'معیشت و حمایت', 'name_en' => 'Livelihood & Support', 'name_ar' => 'المعيشة والدعم', 'sort_order' => 1],
            ['slug' => 'health', 'name_fa' => 'درمان و سلامت', 'name_en' => 'Health & Treatment', 'name_ar' => 'الصحة والعلاج', 'sort_order' => 2],
            ['slug' => 'education', 'name_fa' => 'آموزش', 'name_en' => 'Education', 'name_ar' => 'التعليم', 'sort_order' => 3],
            ['slug' => 'housing', 'name_fa' => 'مسکن', 'name_en' => 'Housing', 'name_ar' => 'السكن', 'sort_order' => 4],
            ['slug' => 'culture', 'name_fa' => 'فرهنگی', 'name_en' => 'Culture', 'name_ar' => 'ثقافي', 'sort_order' => 5],
        ];
        foreach ($categories as $category) {
            Category::firstOrCreate(['slug' => $category['slug']], $category);
        }
    }

    private function seedAboutPage(): void
    {
        $page = ContentPage::firstOrCreate(
            ['slug' => 'about'],
            ['status' => 'published', 'sort_order' => 1]
        );
        PageTranslation::firstOrCreate(
            ['content_page_id' => $page->id, 'locale' => 'fa'],
            [
                'title' => 'درباره میاندار',
                'body' => '<p>میاندار یک مؤسسه خیریه است که با هدف حمایت از خانواده‌های نیازمند و اجرای پویش‌های شفاف و انسان‌محور فعالیت می‌کند.</p><p>متن این صفحه از پنل مدیریت قابل ویرایش است.</p>',
                'translation_status' => 'source',
                'is_manual_locked' => true,
            ]
        );
    }

    private function seedAdminFromEnv(): void
    {
        $email = env('SEED_ADMIN_EMAIL');
        $password = env('SEED_ADMIN_PASSWORD');
        if (!$email || !$password) {
            $this->command?->warn('SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD not set — no admin user created. See docs/INSTALL_CPANEL.md.');
            return;
        }
        if (strlen((string) $password) < 12) {
            $this->command?->warn('SEED_ADMIN_PASSWORD must be at least 12 characters — skipped.');
            return;
        }
        $user = User::firstOrCreate(
            ['email' => strtolower((string) $email)],
            [
                'display_name' => env('SEED_ADMIN_NAME', 'Super Admin'),
                'password' => Hash::make((string) $password),
                'status' => 'active',
                'locale' => 'fa',
                'is_super_admin' => true,
            ]
        );
        if (!$user->is_super_admin) {
            $user->forceFill(['is_super_admin' => true])->save();
        }
        $this->command?->info('Super admin ready: '.$user->email);
    }
}
