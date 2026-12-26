<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Donation;
use App\Policies\DonationPolicy;
use App\Services\AuditService;
use App\Services\ExportService;
use App\Services\FinanceService;
use App\Services\PermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class DonationAdminController extends Controller
{
    public function __construct(
        private readonly PermissionService $permissions,
        private readonly FinanceService $finance,
        private readonly ExportService $exports,
        private readonly AuditService $audit,
        private readonly DonationPolicy $policy,
    ) {
    }

    public function index(Request $request): View
    {
        $query = $this->scopedQuery($request);
        $this->applyFilters($query, $request);
        return view('admin.donations.index', [
            'donations' => $query->orderByDesc('id')->paginate(25)->withQueryString(),
            'campaigns' => $this->campaignOptions($request, 'donations', 'read'),
            'canSensitive' => $this->policy->viewSensitive($request->user()),
            'filters' => $request->only(['campaign_id', 'status', 'method', 'q', 'from', 'to']),
        ]);
    }

    public function create(Request $request): View
    {
        return view('admin.donations.manual-form', [
            'campaigns' => $this->campaignOptions($request, 'donations', 'create'),
            'donation' => new Donation(['method' => Donation::METHOD_MANUAL, 'currency' => 'IRR']),
        ]);
    }

    public function storeManual(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'campaign_id' => ['required', 'integer', 'exists:campaigns,id'],
            'amount_minor' => ['required', 'integer', 'min:1'],
            'donor_name' => ['nullable', 'string', 'max:120'],
            'donor_phone' => ['nullable', 'string', 'max:30'],
            'donor_email' => ['nullable', 'email', 'max:255'],
            'is_anonymous' => ['nullable', 'boolean'],
            'note' => ['nullable', 'string', 'max:2000'],
            'idempotency_key' => ['nullable', 'string', 'max:80'],
        ]);

        $campaign = Campaign::findOrFail($data['campaign_id']);
        $user = $request->user();
        if (!$this->permissions->allowsForCampaign($user, 'donations', 'create', $campaign)) {
            // Two-step: readable but unwritable → 403; unreadable → 404.
            if ($this->permissions->allowsForCampaign($user, 'donations', 'read', $campaign)) {
                abort(403, 'Missing permission: donations:create');
            }
            abort(404);
        }

        $donation = $this->finance->createManualDonation($data + [
            'idempotency_key' => $data['idempotency_key'] ?? ('admin-'.$user->id.'-'.uniqid('', true)),
        ], $user);

        return redirect()->route('admin.donations.index')
            ->with('status', 'Manual donation recorded ('.$donation->reference_code.').');
    }

    public function show(Request $request, Donation $donation): View
    {
        $donation->load(['campaign', 'recorder', 'attempts']);
        if ($donation->campaign === null
            || !$this->permissions->allowsForCampaign($request->user(), 'donations', 'read', $donation->campaign)) {
            abort(404);
        }
        return view('admin.donations.show', [
            'donation' => $donation,
            'canSensitive' => $this->policy->viewSensitive($request->user(), $donation),
        ]);
    }

    public function export(Request $request): mixed
    {
        $format = (string) $request->query('format', 'csv');
        $query = $this->scopedQuery($request);
        $this->applyFilters($query, $request);
        $donations = $query->with('campaign')->orderByDesc('id')->take(10000)->get();

        $sensitiveIds = $request->user()->is_super_admin
            ? null
            : $this->permissions->scopedCampaignIds($request->user(), 'donations', 'read_sensitive');
        $includeSensitive = $sensitiveIds === null
            || $donations->every(fn ($d) => in_array((int) $d->campaign_id, $sensitiveIds, true));

        $this->audit->log('donation.exported', Donation::class, null, [
            'format' => $format,
            'count' => $donations->count(),
            'includes_sensitive' => $includeSensitive,
        ]);

        return match ($format) {
            'xlsx' => $this->exports->donationsXlsx($donations, $includeSensitive),
            'pdf' => $this->exports->donationsPdf($donations, $includeSensitive),
            default => $this->exports->donationsCsv($donations, $includeSensitive),
        };
    }

    private function scopedQuery(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $user = $request->user();
        $ids = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, 'donations', 'read');
        $query = Donation::query()->with('campaign');
        if ($ids !== null) {
            $query->whereIn('campaign_id', $ids);
        }
        return $query;
    }

    private function applyFilters($query, Request $request): void
    {
        if ($campaignId = $request->query('campaign_id')) {
            $query->where('campaign_id', $campaignId);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($method = $request->query('method')) {
            $query->where('method', $method);
        }
        if ($from = $request->query('from')) {
            $query->whereDate('created_at', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('created_at', '<=', $to);
        }
        if ($search = trim((string) $request->query('q', ''))) {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('donor_name', 'LIKE', $term)
                    ->orWhere('donor_email', 'LIKE', $term)
                    ->orWhere('donor_phone', 'LIKE', $term)
                    ->orWhere('reference_code', 'LIKE', $term);
            });
        }
    }

    private function campaignOptions(Request $request, string $resource, string $action)
    {
        $user = $request->user();
        $ids = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, $resource, $action);
        $query = Campaign::query()->with('translations');
        if ($ids !== null) {
            $query->whereIn('id', $ids);
        }
        return $query->orderByDesc('id')->get();
    }
}
