<?php
namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Category;
use App\Models\Donation;
use App\Models\Expense;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PublicCampaignController extends Controller
{
    public function index(Request $request): View
    {
        $locale = app()->getLocale();
        $categorySlug = $request->query('category');
        $search = trim((string) $request->query('q', ''));
        $sort = (string) $request->query('sort', 'newest');

        $query = Campaign::query()
            ->published()
            ->with(['translations', 'coverMedia', 'category'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor');

        if ($categorySlug) {
            $query->whereHas('category', fn ($q) => $q->where('slug', $categorySlug));
        }
        if ($search !== '') {
            // Parameterised LIKE across all locale titles (SQLi-safe).
            $term = '%'.$search.'%';
            $query->whereHas('translations', function ($q) use ($term) {
                $q->where('title', 'LIKE', $term)
                    ->orWhere('short_description', 'LIKE', $term);
            });
        }
        match ($sort) {
            'goal' => $query->orderByDesc('goal_amount_minor'),
            'progress' => $query->orderByDesc('donations_sum_amount_minor'),
            default => $query->orderByDesc('published_at'),
        };

        $campaigns = $query->paginate(12)->withQueryString();

        return view('public.campaigns.index', [
            'campaigns' => $campaigns,
            'categories' => Category::query()->where('is_active', true)->orderBy('sort_order')->get(),
            'currentCategory' => $categorySlug,
            'search' => $search,
            'sort' => $sort,
        ]);
    }

    public function show(string $locale, string $slug): View
    {
        $campaign = Campaign::query()
            ->published()
            ->where('slug', $slug)
            ->with(['translations', 'coverMedia', 'category', 'series'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor')
            ->withSum(['financial_adjustments as financial_adjustments_sum_amount_minor'], 'amount_minor')
            ->withSum(['expenses as expenses_sum_amount_minor' => fn ($q) => $q->where('status', Expense::STATUS_APPROVED)], 'amount_minor')
            ->firstOrFail();

        $recentDonations = Donation::query()
            ->where('campaign_id', $campaign->id)
            ->where('status', Donation::STATUS_SUCCESSFUL)
            ->orderByDesc('created_at')
            ->take(10)
            ->get();

        $approvedExpenses = Expense::query()
            ->where('campaign_id', $campaign->id)
            ->where('status', Expense::STATUS_APPROVED)
            ->orderByDesc('approved_at')
            ->get(['id', 'title', 'amount_minor', 'currency', 'approved_at']);

        $related = Campaign::query()
            ->published()
            ->whereKeyNot($campaign->id)
            ->when($campaign->category_id, fn ($q) => $q->where('category_id', $campaign->category_id))
            ->with(['translations', 'coverMedia'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor')
            ->orderByDesc('published_at')
            ->take(4)
            ->get();

        return view('public.campaigns.show', [
            'campaign' => $campaign,
            'recentDonations' => $recentDonations,
            'approvedExpenses' => $approvedExpenses,
            'related' => $related,
            'idempotencyKey' => (string) \Illuminate\Support\Str::uuid(),
        ]);
    }
}
