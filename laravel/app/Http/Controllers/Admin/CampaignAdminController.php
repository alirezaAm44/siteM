<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Admin\Concerns\ManagesTranslations;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\CampaignSeries;
use App\Models\Category;
use App\Models\MediaAsset;
use App\Policies\CampaignPolicy;
use App\Services\AuditService;
use App\Services\PermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class CampaignAdminController extends Controller
{
    use ManagesTranslations;

    private const TRANSLATED_FIELDS = ['title', 'short_description', 'description', 'meta_title', 'meta_description'];

    public function __construct(
        private readonly AuditService $audit,
        private readonly PermissionService $permissions,
        private readonly CampaignPolicy $policy,
    ) {
    }

    public function index(Request $request): View
    {
        $user = $request->user();
        $ids = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, 'campaigns', 'read');
        $query = Campaign::query()->with(['translations', 'category', 'series', 'coverMedia']);
        if ($ids !== null) {
            $query->whereIn('id', $ids);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($search = trim((string) $request->query('q', ''))) {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('slug', 'LIKE', $term)
                    ->orWhereHas('translations', fn ($t) => $t->where('title', 'LIKE', $term));
            });
        }
        return view('admin.campaigns.index', [
            'campaigns' => $query->orderByDesc('updated_at')->paginate(20)->withQueryString(),
        ]);
    }

    public function create(): View
    {
        return view('admin.campaigns.form', $this->formData(new Campaign([
            'status' => Campaign::STATUS_DRAFT,
            'currency' => 'IRR',
        ])));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate($this->rules() + $this->translationRules(self::TRANSLATED_FIELDS));
        $campaign = Campaign::create([
            'series_id' => $data['series_id'] ?? null,
            'category_id' => $data['category_id'] ?? null,
            'slug' => $data['slug'],
            'status' => Campaign::STATUS_DRAFT,
            'featured' => $request->boolean('featured'),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
            'goal_amount_minor' => $data['goal_amount_minor'] ?? null,
            'currency' => $data['currency'] ?? 'IRR',
            'cover_media_id' => $data['cover_media_id'] ?? null,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
            'created_by' => $request->user()->id,
        ]);
        $this->syncTranslations($campaign, 'translations', $data, self::TRANSLATED_FIELDS, ['description']);
        $this->audit->log('campaign.created', Campaign::class, $campaign->id, ['slug' => $campaign->slug], (int) $campaign->id);
        return redirect()->route('admin.campaigns.index')->with('status', 'Campaign created.');
    }

    public function edit(string $id): View
    {
        $campaign = $this->readableCampaign($id);
        if (!$this->policy->update(request()->user(), $campaign)) {
            abort(403, 'Missing permission: campaigns:update');
        }
        return view('admin.campaigns.form', $this->formData($campaign));
    }

    public function update(Request $request, string $id): RedirectResponse
    {
        $campaign = $this->readableCampaign($id);
        if (!$this->policy->update($request->user(), $campaign)) {
            abort(403, 'Missing permission: campaigns:update');
        }
        $data = $request->validate($this->rules($campaign) + $this->translationRules(self::TRANSLATED_FIELDS));
        $campaign->update([
            'series_id' => $data['series_id'] ?? null,
            'category_id' => $data['category_id'] ?? null,
            'slug' => $data['slug'],
            'featured' => $request->boolean('featured'),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
            'goal_amount_minor' => $data['goal_amount_minor'] ?? null,
            'currency' => $data['currency'] ?? 'IRR',
            'cover_media_id' => $data['cover_media_id'] ?? null,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
        ]);
        $this->syncTranslations($campaign, 'translations', $data, self::TRANSLATED_FIELDS, ['description']);
        $this->audit->log('campaign.updated', Campaign::class, $campaign->id, ['slug' => $campaign->slug], (int) $campaign->id);
        return redirect()->route('admin.campaigns.index')->with('status', 'Campaign updated.');
    }

    public function publish(Request $request, string $id): RedirectResponse
    {
        $campaign = $this->readableCampaign($id);
        if (!$this->policy->publish($request->user(), $campaign)) {
            abort(403, 'Missing permission: campaigns:publish');
        }
        $campaign->forceFill([
            'status' => Campaign::STATUS_PUBLISHED,
            'published_at' => $campaign->published_at ?? now(),
        ])->save();
        $this->audit->log('campaign.published', Campaign::class, $campaign->id, [], (int) $campaign->id);
        return back()->with('status', 'Campaign published.');
    }

    public function unpublish(Request $request, string $id): RedirectResponse
    {
        $campaign = $this->readableCampaign($id);
        if (!$this->policy->publish($request->user(), $campaign)) {
            abort(403, 'Missing permission: campaigns:publish');
        }
        $campaign->forceFill(['status' => Campaign::STATUS_DRAFT])->save();
        $this->audit->log('campaign.unpublished', Campaign::class, $campaign->id, [], (int) $campaign->id);
        return back()->with('status', 'Campaign unpublished.');
    }

    /** Soft delete = archive (financial history is never destroyed). */
    public function destroy(Request $request, string $id): RedirectResponse
    {
        $campaign = $this->readableCampaign($id);
        if (!$this->policy->delete($request->user(), $campaign)) {
            abort(403, 'Missing permission: campaigns:delete');
        }
        $campaign->forceFill(['status' => Campaign::STATUS_ARCHIVED])->save();
        $this->audit->log('campaign.archived', Campaign::class, $campaign->id, [], (int) $campaign->id);
        return redirect()->route('admin.campaigns.index')->with('status', 'Campaign archived.');
    }

    /** Two-step visibility: unreadable → 404 (no existence oracle). */
    private function readableCampaign(string $id): Campaign
    {
        $campaign = Campaign::query()->with('translations')->findOrFail($id);
        if (!$this->permissions->canReadCampaign(request()->user(), $campaign)) {
            abort(404);
        }
        return $campaign;
    }

    private function rules(?Campaign $campaign = null): array
    {
        $unique = Rule::unique('campaigns', 'slug');
        if ($campaign) {
            $unique = $unique->ignore($campaign->id);
        }
        return [
            'slug' => ['required', 'string', 'max:160', 'regex:/^[a-z0-9\-]+$/', $unique],
            'series_id' => ['nullable', 'integer', 'exists:campaign_series,id'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'goal_amount_minor' => ['nullable', 'integer', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'cover_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date'],
        ];
    }

    private function formData(Campaign $campaign): array
    {
        return [
            'campaign' => $campaign,
            'categories' => Category::query()->orderBy('sort_order')->get(),
            'seriesList' => CampaignSeries::query()->orderBy('sort_order')->get(),
            'mediaOptions' => MediaAsset::query()->where('visibility', 'public')->orderByDesc('id')->take(100)->get(),
            'values' => $this->translationFormData($campaign, self::TRANSLATED_FIELDS),
        ];
    }
}
