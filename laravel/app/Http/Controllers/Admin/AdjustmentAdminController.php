<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\FinancialAdjustment;
use App\Services\AuditService;
use App\Services\PermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class AdjustmentAdminController extends Controller
{
    public function __construct(
        private readonly PermissionService $permissions,
        private readonly AuditService $audit,
    ) {
    }

    public function index(Request $request): View
    {
        $user = $request->user();
        $ids = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, 'donations', 'read');
        $query = FinancialAdjustment::query()->with(['campaign.translations', 'creator']);
        if ($ids !== null) {
            $query->whereIn('campaign_id', $ids);
        }
        if ($campaignId = $request->query('campaign_id')) {
            $query->where('campaign_id', $campaignId);
        }
        return view('admin.adjustments.index', [
            'adjustments' => $query->orderByDesc('id')->paginate(25),
            'campaigns' => $this->campaignOptions($request),
        ]);
    }

    public function create(Request $request): View
    {
        return view('admin.adjustments.form', [
            'adjustment' => new FinancialAdjustment(),
            'campaigns' => $this->campaignOptions($request),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'campaign_id' => ['required', 'integer', 'exists:campaigns,id'],
            'amount_minor' => ['required', 'integer', 'not_in:0'],
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
        ]);
        $campaign = Campaign::findOrFail($data['campaign_id']);
        $user = $request->user();
        // Adjustments are finance writes: gate on expenses:create scope.
        if (!$this->permissions->allowsForCampaign($user, 'expenses', 'create', $campaign)) {
            if ($this->permissions->allowsForCampaign($user, 'donations', 'read', $campaign)) {
                abort(403, 'Missing permission: expenses:create');
            }
            abort(404);
        }
        $adjustment = FinancialAdjustment::create($data + ['created_by' => $user->id]);
        $this->audit->log('finance.adjustment_created', FinancialAdjustment::class, $adjustment->id, [
            'amount_minor' => $adjustment->amount_minor,
        ], (int) $campaign->id);
        return redirect()->route('admin.adjustments.index')->with('status', 'Adjustment recorded.');
    }

    public function destroy(Request $request, FinancialAdjustment $adjustment): RedirectResponse
    {
        $user = $request->user();
        $campaign = Campaign::find($adjustment->campaign_id);
        if ($campaign === null
            || !$this->permissions->allowsForCampaign($user, 'expenses', 'create', $campaign)) {
            abort(404);
        }
        $adjustment->delete();
        $this->audit->log('finance.adjustment_deleted', FinancialAdjustment::class, $adjustment->id, [], (int) $campaign->id);
        return back()->with('status', 'Adjustment deleted.');
    }

    private function campaignOptions(Request $request)
    {
        $user = $request->user();
        $ids = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, 'expenses', 'create');
        $query = Campaign::query()->with('translations');
        if ($ids !== null) {
            $query->whereIn('id', $ids);
        }
        return $query->orderByDesc('id')->get();
    }
}
