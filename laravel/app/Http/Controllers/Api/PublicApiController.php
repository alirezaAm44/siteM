<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\SetLocale;
use App\Models\Campaign;
use App\Models\Category;
use App\Models\ContentPage;
use App\Models\Donation;
use App\Models\MediaAsset;
use App\Models\NewsPost;
use App\Models\PublicReport;
use App\Models\SliderItem;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Public JSON API parity with the original /api/v1/public/* surface.
 * Read-only, no auth, no sensitive fields. Malformed identifiers produce
 * clean 404s — never 500s (audit F-01).
 */
class PublicApiController extends Controller
{
    public function __construct(private readonly SettingsService $settings)
    {
    }

    public function stats(): JsonResponse
    {
        return response()->json(['data' => [
            'campaigns' => Campaign::query()->published()->count(),
            'reports' => PublicReport::query()->published()->count(),
            'donations_count' => Donation::query()->where('status', Donation::STATUS_SUCCESSFUL)->count(),
            'donations_minor' => (int) Donation::query()->where('status', Donation::STATUS_SUCCESSFUL)->sum('amount_minor'),
        ]]);
    }

    public function categories(): JsonResponse
    {
        return response()->json(['data' => Category::query()->where('is_active', true)
            ->orderBy('sort_order')->get(['id', 'slug', 'name_fa', 'name_en', 'name_ar'])]);
    }

    public function campaigns(Request $request): JsonResponse
    {
        $locale = $this->locale($request);
        $query = Campaign::query()->published()
            ->with(['translations', 'coverMedia', 'category'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor')
            ->orderByDesc('published_at');

        if ($category = $request->query('category')) {
            $query->whereHas('category', fn ($q) => $q->where('slug', $category));
        }
        if ($search = trim((string) $request->query('q', ''))) {
            $term = '%'.$search.'%';
            $query->whereHas('translations', fn ($q) => $q->where('title', 'LIKE', $term));
        }
        $paginator = $query->paginate(12);
        $items = collect($paginator->items())
            ->map(fn (Campaign $c) => $this->campaignPayload($c, $locale))
            ->values();
        return response()->json([
            'data' => $items,
            'meta' => ['total' => $paginator->total(), 'page' => $paginator->currentPage(), 'per_page' => $paginator->perPage()],
        ]);
    }

    public function campaign(Request $request, string $slug): JsonResponse
    {
        $locale = $this->locale($request);
        $campaign = Campaign::query()->published()->where('slug', $slug)
            ->with(['translations', 'coverMedia', 'category', 'series'])
            ->withSum(['donations as donations_sum_amount_minor' => fn ($q) => $q->where('status', Donation::STATUS_SUCCESSFUL)], 'amount_minor')
            ->first();
        if ($campaign === null) {
            return $this->notFound();
        }
        return response()->json(['data' => $this->campaignPayload($campaign, $locale, true)]);
    }

    public function news(Request $request): JsonResponse
    {
        $locale = $this->locale($request);
        $posts = NewsPost::query()->published()->with(['translations', 'coverMedia'])
            ->orderByDesc('published_at')->paginate(12);
        return response()->json(['data' => collect($posts->items())->map(fn ($p) => [
            'slug' => $p->slug,
            'title' => $p->loc('title', $locale),
            'excerpt' => $p->loc('excerpt', $locale),
            'cover_url' => $p->coverMedia?->publicUrl(),
            'published_at' => $p->published_at,
        ])->values()]);
    }

    public function newsPost(Request $request, string $slug): JsonResponse
    {
        $locale = $this->locale($request);
        $post = NewsPost::query()->published()->where('slug', $slug)->with(['translations', 'coverMedia'])->first();
        if ($post === null) {
            return $this->notFound();
        }
        return response()->json(['data' => [
            'slug' => $post->slug,
            'title' => $post->loc('title', $locale),
            'excerpt' => $post->loc('excerpt', $locale),
            'body' => $post->loc('body', $locale),
            'cover_url' => $post->coverMedia?->publicUrl(),
            'published_at' => $post->published_at,
        ]]);
    }

    public function pages(): JsonResponse
    {
        return response()->json(['data' => ContentPage::query()->where('status', 'published')
            ->orderBy('sort_order')->pluck('slug')]);
    }

    public function page(Request $request, string $slug): JsonResponse
    {
        $locale = $this->locale($request);
        $page = ContentPage::query()->where('status', 'published')->where('slug', $slug)
            ->with('translations')->first();
        if ($page === null) {
            return $this->notFound();
        }
        return response()->json(['data' => [
            'slug' => $page->slug,
            'title' => $page->loc('title', $locale),
            'body' => $page->loc('body', $locale),
        ]]);
    }

    public function reports(): JsonResponse
    {
        return response()->json(['data' => PublicReport::query()->published()
            ->with('translations')->orderByDesc('published_at')->get()
            ->map(fn ($r) => [
                'slug' => $r->slug,
                'title' => $r->loc('title'),
                'period_start' => $r->period_start,
                'period_end' => $r->period_end,
                'published_at' => $r->published_at,
            ])->values()]);
    }

    public function report(Request $request, string $slug): JsonResponse
    {
        $locale = $this->locale($request);
        $report = PublicReport::query()->published()->where('slug', $slug)->with('translations')->first();
        if ($report === null) {
            return $this->notFound();
        }
        return response()->json(['data' => [
            'slug' => $report->slug,
            'title' => $report->loc('title', $locale),
            'summary' => $report->loc('summary', $locale),
            'period_start' => $report->period_start,
            'period_end' => $report->period_end,
            'totals' => $report->totals,
            'published_at' => $report->published_at,
        ]]);
    }

    public function slider(Request $request): JsonResponse
    {
        $locale = $this->locale($request);
        return response()->json(['data' => SliderItem::query()->where('is_active', true)
            ->with('media')->orderBy('sort_order')->get()
            ->map(fn ($item) => [
                'image_url' => $item->media?->publicUrl(),
                'link_url' => $item->link_url,
                'caption' => $item->captionFor($locale),
            ])->values()]);
    }

    public function settings(): JsonResponse
    {
        return response()->json(['data' => $this->settings->publicValues()]);
    }

    public function mediaCard(string $uuid): JsonResponse
    {
        // Route constraint already enforces UUID shape; double-check here so
        // a malformed id can never become a 500 (audit F-01).
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $uuid)) {
            return $this->notFound();
        }
        $media = MediaAsset::query()->where('uuid', $uuid)->where('visibility', 'public')->first();
        if ($media === null) {
            return $this->notFound();
        }
        return response()->json(['data' => [
            'uuid' => $media->uuid,
            'url' => $media->publicUrl(),
            'mime' => $media->mime,
            'width' => $media->width,
            'height' => $media->height,
            'alt' => $media->altFor(),
        ]]);
    }

    private function locale(Request $request): string
    {
        $locale = (string) ($request->query('locale') ?: $request->header('x-mk-locale') ?: 'fa');
        return in_array($locale, SetLocale::SUPPORTED, true) ? $locale : 'fa';
    }

    private function campaignPayload(Campaign $campaign, string $locale, bool $detail = false): array
    {
        $payload = [
            'slug' => $campaign->slug,
            'title' => $campaign->loc('title', $locale),
            'short_description' => $campaign->loc('short_description', $locale),
            'cover_url' => $campaign->coverMedia?->publicUrl(),
            'goal_amount_minor' => $campaign->goal_amount_minor,
            'confirmed_amount_minor' => $campaign->confirmedMinor(),
            'progress_percent' => round($campaign->progressPercent(), 2),
            'category' => $campaign->category?->slug,
            'featured' => $campaign->featured,
            'published_at' => $campaign->published_at,
        ];
        if ($detail) {
            $payload['description'] = $campaign->loc('description', $locale);
            $payload['balance_minor'] = $campaign->balanceMinor();
        }
        return $payload;
    }

    private function notFound(): JsonResponse
    {
        return response()->json(['error' => ['code' => 'NOT_FOUND', 'message' => 'Not found.']], 404);
    }
}
