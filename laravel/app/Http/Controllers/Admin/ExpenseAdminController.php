<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Expense;
use App\Models\MediaAsset;
use App\Policies\ExpensePolicy;
use App\Services\AuditService;
use App\Services\ExportService;
use App\Services\FinanceService;
use App\Services\PermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class ExpenseAdminController extends Controller
{
    public function __construct(
        private readonly PermissionService $permissions,
        private readonly FinanceService $finance,
        private readonly AuditService $audit,
        private readonly ExpensePolicy $policy,
        private readonly ExportService $exports,
    ) {
    }

    public function index(Request $request): View
    {
        $query = $this->scopedQuery($request);
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($campaignId = $request->query('campaign_id')) {
            $query->where('campaign_id', $campaignId);
        }
        return view('admin.expenses.index', [
            'expenses' => $query->orderByDesc('id')->paginate(25)->withQueryString(),
            'campaigns' => $this->campaignOptions($request),
        ]);
    }

    public function create(Request $request): View
    {
        return view('admin.expenses.form', [
            'expense' => new Expense(['status' => Expense::STATUS_DRAFT, 'currency' => 'IRR']),
            'campaigns' => $this->campaignOptions($request),
            'mediaOptions' => collect(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validateData($request);
        $campaign = $this->writableCampaign($request, (int) $data['campaign_id'], 'create');
        $expense = Expense::create($data + [
            'status' => Expense::STATUS_DRAFT,
            'created_by' => $request->user()->id,
        ]);
        $this->audit->log('expense.created', Expense::class, $expense->id, [
            'amount_minor' => $expense->amount_minor,
        ], (int) $campaign->id);
        return redirect()->route('admin.expenses.index')->with('status', 'Expense draft created.');
    }

    public function edit(Request $request, Expense $expense): View
    {
        $expense->load(['campaign.translations', 'creator']);
        if ($expense->campaign === null
            || !$this->permissions->allowsForCampaign($request->user(), 'expenses', 'read', $expense->campaign)) {
            abort(404);
        }
        $mediaOptions = MediaAsset::query()
            ->where('visibility', 'private')
            ->where('campaign_id', $expense->campaign_id)
            ->orderByDesc('id')->get();
        return view('admin.expenses.form', [
            'expense' => $expense,
            'campaigns' => $this->campaignOptions($request),
            'mediaOptions' => $mediaOptions,
        ]);
    }

    public function update(Request $request, Expense $expense): RedirectResponse
    {
        if ($expense->campaign === null) {
            abort(404);
        }
        if (!$this->permissions->allowsForCampaign($request->user(), 'expenses', 'read', $expense->campaign)) {
            abort(404);
        }
        if (!$this->policy->update($request->user(), $expense)) {
            abort(403, 'Missing permission: expenses:update');
        }
        if (!in_array($expense->status, [Expense::STATUS_DRAFT, Expense::STATUS_REJECTED], true)) {
            return back()->withErrors(['expense' => 'Only draft or rejected expenses can be edited.']);
        }
        $data = $this->validateData($request);
        $expense->update($data);
        $this->audit->log('expense.updated', Expense::class, $expense->id, [], (int) $expense->campaign_id);
        return redirect()->route('admin.expenses.index')->with('status', 'Expense updated.');
    }

    public function submit(Request $request, Expense $expense): RedirectResponse
    {
        $this->ensureReadable($request, $expense);
        try {
            $this->finance->submitExpense($expense, $request->user());
        } catch (\Illuminate\Validation\ValidationException $e) {
            return back()->withErrors($e->errors());
        }
        return back()->with('status', 'Expense submitted for approval.');
    }

    public function approve(Request $request, Expense $expense): RedirectResponse
    {
        $this->ensureReadable($request, $expense);
        if (!$this->policy->approve($request->user(), $expense)) {
            abort(403, 'Missing permission: expenses:approve (or maker-checker violation).');
        }
        try {
            $this->finance->approveExpense($expense, $request->user());
        } catch (\Illuminate\Validation\ValidationException $e) {
            return back()->withErrors($e->errors());
        }
        return back()->with('status', 'Expense approved.');
    }

    public function reject(Request $request, Expense $expense): RedirectResponse
    {
        $this->ensureReadable($request, $expense);
        if (!$this->policy->approve($request->user(), $expense)) {
            abort(403, 'Missing permission: expenses:approve (or maker-checker violation).');
        }
        $data = $request->validate(['reason' => ['required', 'string', 'max:2000']]);
        try {
            $this->finance->rejectExpense($expense, $request->user(), $data['reason']);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return back()->withErrors($e->errors());
        }
        return back()->with('status', 'Expense rejected.');
    }

    public function destroy(Request $request, Expense $expense): RedirectResponse
    {
        $this->ensureReadable($request, $expense);
        if ($expense->status !== Expense::STATUS_DRAFT) {
            return back()->withErrors(['expense' => 'Only draft expenses can be deleted.']);
        }
        $expense->delete();
        $this->audit->log('expense.deleted', Expense::class, $expense->id, [], (int) $expense->campaign_id);
        return redirect()->route('admin.expenses.index')->with('status', 'Expense draft deleted.');
    }

    public function export(Request $request): mixed
    {
        $query = $this->scopedQuery($request);
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        $expenses = $query->with(['campaign', 'creator', 'approver'])->orderByDesc('id')->take(10000)->get();
        $this->audit->log('expense.exported', Expense::class, null, ['count' => $expenses->count()]);
        return $this->exports->expensesXlsx($expenses);
    }

    private function ensureReadable(Request $request, Expense $expense): void
    {
        if ($expense->campaign === null
            || !$this->permissions->allowsForCampaign($request->user(), 'expenses', 'read', $expense->campaign)) {
            abort(404);
        }
    }

    private function writableCampaign(Request $request, int $campaignId, string $action): Campaign
    {
        $campaign = Campaign::findOrFail($campaignId);
        $user = $request->user();
        if (!$this->permissions->allowsForCampaign($user, 'expenses', $action, $campaign)) {
            if ($this->permissions->allowsForCampaign($user, 'expenses', 'read', $campaign)) {
                abort(403, 'Missing permission: expenses:'.$action);
            }
            abort(404);
        }
        return $campaign;
    }

    private function validateData(Request $request): array
    {
        return $request->validate([
            'campaign_id' => ['required', 'integer', 'exists:campaigns,id'],
            'title' => ['required', 'string', 'max:255'],
            'amount_minor' => ['required', 'integer', 'min:1'],
            'currency' => ['nullable', 'string', 'max:10'],
            'description' => ['nullable', 'string', 'max:5000'],
            'document_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
        ]);
    }

    private function scopedQuery(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $user = $request->user();
        $ids = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, 'expenses', 'read');
        $query = Expense::query()->with(['campaign.translations', 'creator', 'approver']);
        if ($ids !== null) {
            $query->whereIn('campaign_id', $ids);
        }
        return $query;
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
