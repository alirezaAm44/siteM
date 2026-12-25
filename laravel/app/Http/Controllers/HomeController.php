<?php
namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\NewsPost;
use App\Models\PublicReport;
use App\Models\SliderItem;
use App\Services\SettingsService;
use Illuminate\Http\Request;
use Illuminate\View\View;

class HomeController extends Controller
{
    public function __construct(private readonly SettingsService $settings)
    {
    }

    public function index(Request $request): View
    {
        $locale = app()->getLocale();

        $slider = SliderItem::query()
            ->where('is_active', true)
            ->with('media')
            ->orderBy('sort_order')->orderBy('id')
            ->get();

        $featured = Campaign::query()
            ->published()
            ->where('featured', true)
            ->with(['translations', 'coverMedia', 'category'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor')
            ->orderBy('sort_order')->orderByDesc('published_at')
            ->take(10)
            ->get();

        $latest = Campaign::query()
            ->published()
            ->where('featured', false)
            ->with(['translations', 'coverMedia', 'category'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor')
            ->orderByDesc('published_at')
            ->take(5)
            ->get();

        $news = NewsPost::query()
            ->published()
            ->with(['translations', 'coverMedia'])
            ->orderByDesc('published_at')
            ->take(3)
            ->get()
            ->filter(fn ($post) => $post->localizedTranslation($locale) !== null)
            ->values();

        $stats = [
            'campaigns' => Campaign::query()->published()->count(),
            'reports' => PublicReport::query()->published()->count(),
            'donations_minor' => (int) Donation::query()->where('status', Donation::STATUS_SUCCESSFUL)->sum('amount_minor'),
            'donations_count' => Donation::query()->where('status', Donation::STATUS_SUCCESSFUL)->count(),
        ];

        return view('public.home', [
            'slider' => $slider,
            'featured' => $featured,
            'latest' => $latest,
            'news' => $news,
            'stats' => $stats,
            'heroSlogan' => $this->settings->localized('heroSlogan', $locale),
        ]);
    }
}
