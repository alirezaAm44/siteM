<?php
namespace Database\Seeders;

use App\Models\Campaign;
use App\Models\CampaignTranslation;
use App\Models\Category;
use App\Models\Donation;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo content for local/staging evaluation only (SEED_DEMO_CONTENT=true).
 * Never run in production.
 */
class DemoContentSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::query()->where('is_super_admin', true)->first();
        $categoryId = Category::query()->value('id');

        $campaigns = [
            [
                'slug' => 'winter-support',
                'featured' => true,
                'goal' => 500000000,
                'title' => 'پویش حمایت زمستانی خانواده‌ها',
                'short' => 'تأمین بسته‌های معیشتی و اقلام ضروری برای خانواده‌های تحت حمایت در آستانه زمستان.',
            ],
            [
                'slug' => 'student-aid',
                'featured' => false,
                'goal' => 200000000,
                'title' => 'کمک به تأمین لوازم تحصیل دانش‌آموزان',
                'short' => 'تهیه کیف و لوازم‌التحریر برای دانش‌آموزان مناطق کم‌برخوردار.',
            ],
        ];

        foreach ($campaigns as $index => $row) {
            $campaign = Campaign::firstOrCreate(
                ['slug' => $row['slug']],
                [
                    'category_id' => $categoryId,
                    'status' => Campaign::STATUS_PUBLISHED,
                    'featured' => $row['featured'],
                    'sort_order' => $index,
                    'goal_amount_minor' => $row['goal'],
                    'currency' => 'IRR',
                    'published_at' => now()->subDays($index + 1),
                    'created_by' => $admin?->id,
                ]
            );
            CampaignTranslation::firstOrCreate(
                ['campaign_id' => $campaign->id, 'locale' => 'fa'],
                [
                    'title' => $row['title'],
                    'short_description' => $row['short'],
                    'description' => '<p>'.$row['short'].'</p><p>این یک متن نمونه برای ارزیابی محیط دمو است.</p>',
                    'translation_status' => 'source',
                    'is_manual_locked' => true,
                ]
            );

            if (Donation::query()->where('campaign_id', $campaign->id)->doesntExist()) {
                Donation::create([
                    'campaign_id' => $campaign->id,
                    'donor_name' => 'حامی نمونه',
                    'amount_minor' => (int) ($row['goal'] / 4),
                    'currency' => 'IRR',
                    'method' => Donation::METHOD_MANUAL,
                    'status' => Donation::STATUS_SUCCESSFUL,
                    'recorded_by' => $admin?->id,
                    'confirmed_at' => now(),
                ]);
            }
        }
    }
}
