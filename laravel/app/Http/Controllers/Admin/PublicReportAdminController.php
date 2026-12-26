<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Admin\Concerns\ManagesTranslations;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\PublicReport;
use App\Policies\PublicReportPolicy;
use App\Services\AuditService;
use App\Services\FinanceService;
use App\Services\PermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class PublicReportAdminController extends Controller
{
    use ManagesTranslations;

    private const FIELDS = ['title', 'summary'];

    public function __construct(
        private readonly AuditService $audit,
        private readonly PermissionService $permissions,
        private readonly FinanceService $finance,
        private readonly PublicReportPolicy $policy,
    ) {
    }

    public function index(Request $request): View
    {
        $user = $request->user();
        $query = PublicReport::query()->with(['translations', 'campaign.translations']);
        if (!$user->is_super_admin) {
            $ids = $this->permissions->scopedCampaignIds($user, 'public_reports', 'read');
            $query->where(function ($q) use ($ids, $user) {
                if ($ids === null) {
                    return; // global read: everything
                }
                $q->whereIn('campaign_id', $ids);
                if ($user->canDo('public_reports', 'read', 'global')) {
                    $q->orWhereNull('campaign_id');
                }
            });
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        return view('admin.reports.index', [
            'reports' => $query->orderByDesc('id')->paginate(20)->withQueryString(),
        ]);
    }

    public function create(Request $request): View
    {
        return view('admin.reports.form', $this->formData(new PublicReport(['status' => PublicReport::STATUS_DRAFT])));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate($this->rules() + $this->translationRules(self::FIELDS));
        $this->ensureCanWrite($request, $data['campaign_id'] ?? null, 'create');
        $report = PublicReport::create([
            'campaign_id' => $data['campaign_id'] ?? null,
            'slug' => $data['slug'],
            'status' => PublicReport::STATUS_DRAFT,
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
            'created_by' => $request->user()->id,
        ]);
        $this->syncTranslations($report, 'translations', $data, self::FIELDS, ['summary']);
        $this->audit->log('report.created', PublicReport::class, $report->id, ['slug' => $report->slug], $report->campaign_id);
        return redirect()->route('admin.reports.index')->with('status', 'Report draft created.');
    }

    public function edit(Request $request, PublicReport $report): View
    {
        $this->ensureReadable($request, $report);
        if (!$this->policy->update($request->user(), $report)) {
            abort(403, 'Missing permission: public_reports:update');
        }
        $report->load('translations');
        return view('admin.reports.form', $this->formData($report));
    }

    public function update(Request $request, PublicReport $report): RedirectResponse
    {
        $this->ensureReadable($request, $report);
        if (!$this->policy->update($request->user(), $report)) {
            abort(403, 'Missing permission: public_reports:update');
        }
        if (!in_array($report->status, [PublicReport::STATUS_DRAFT, PublicReport::STATUS_REJECTED], true)) {
            return back()->withErrors(['report' => 'Only draft or rejected reports can be edited.']);
        }
        $data = $request->validate($this->rules($report) + $this->translationRules(self::FIELDS));
        $report->update([
            'campaign_id' => $data['campaign_id'] ?? null,
            'slug' => $data['slug'],
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
        ]);
        $this->syncTranslations($report, 'translations', $data, self::FIELDS, ['summary']);
        $this->audit->log('report.updated', PublicReport::class, $report->id, [], $report->campaign_id);
        return redirect()->route('admin.reports.index')->with('status', 'Report updated.');
    }

    public function submit(Request $request, PublicReport $report): RedirectResponse
    {
        $this->ensureReadable($request, $report);
        if (!$this->policy->update($request->user(), $report) || $report->status !== PublicReport::STATUS_DRAFT) {
            return back()->withErrors(['report' => 'This report cannot be submitted now.']);
        }
        $report->forceFill(['status' => PublicReport::STATUS_PENDING])->save();
        $this->audit->log('report.submitted', PublicReport::class, $report->id, [], $report->campaign_id);
        return back()->with('status', 'Report submitted for approval.');
    }

    public function approve(Request $request, PublicReport $report): RedirectResponse
    {
        $this->ensureReadable($request, $report);
        if (!$this->policy->approve($request->user(), $report)) {
            abort(403, 'Missing permission: public_reports:approve');
        }
        if ((int) $report->created_by === (int) $request->user()->id) {
            return back()->withErrors(['report' => 'The creator cannot approve their own report (maker-checker).']);
        }
        if ($report->status !== PublicReport::STATUS_PENDING) {
            return back()->withErrors(['report' => 'Only pending reports can be approved.']);
        }
        $report->forceFill([
            'status' => PublicReport::STATUS_APPROVED,
            'approved_by' => $request->user()->id,
            'approved_at' => now(),
        ])->save();
        $this->audit->log('report.approved', PublicReport::class, $report->id, [], $report->campaign_id);
        return back()->with('status', 'Report approved.');
    }

    public function reject(Request $request, PublicReport $report): RedirectResponse
    {
        $this->ensureReadable($request, $report);
        if (!$this->policy->approve($request->user(), $report)) {
            abort(403, 'Missing permission: public_reports:approve');
        }
        if ($report->status !== PublicReport::STATUS_PENDING) {
            return back()->withErrors(['report' => 'Only pending reports can be rejected.']);
        }
        $report->forceFill(['status' => PublicReport::STATUS_REJECTED])->save();
        $this->audit->log('report.rejected', PublicReport::class, $report->id, [], $report->campaign_id);
        return back()->with('status', 'Report rejected.');
    }

    public function publish(Request $request, PublicReport $report): RedirectResponse
    {
        $this->ensureReadable($request, $report);
        if (!$this->policy->publish($request->user(), $report)) {
            abort(403, 'Missing permission: public_reports:publish');
        }
        if ($report->status !== PublicReport::STATUS_APPROVED) {
            return back()->withErrors(['report' => 'Only approved reports can be published.']);
        }
        $report->forceFill([
            'status' => PublicReport::STATUS_PUBLISHED,
            'published_by' => $request->user()->id,
            'published_at' => now(),
            'totals' => $this->finance->snapshotForReport($report),
        ])->save();
        $this->audit->log('report.published', PublicReport::class, $report->id, [], $report->campaign_id);
        return back()->with('status', 'Report published.');
    }

    public function destroy(Request $request, PublicReport $report): RedirectResponse
    {
        $this->ensureReadable($request, $report);
        if ($report->status !== PublicReport::STATUS_DRAFT) {
            return back()->withErrors(['report' => 'Only draft reports can be deleted.']);
        }
        $report->delete();
        $this->audit->log('report.deleted', PublicReport::class, $report->id, [], $report->campaign_id);
        return redirect()->route('admin.reports.index')->with('status', 'Report draft deleted.');
    }

    private function ensureReadable(Request $request, PublicReport $report): void
    {
        if ($this->policy->update($request->user(), $report)
            || $this->policy->approve($request->user(), $report)
            || $this->policy->publish($request->user(), $report)
            || $request->user()->is_super_admin) {
            return;
        }
        // Fall back to read-scope check.
        $user = $request->user();
        if ($report->campaign_id === null) {
            if ($user->canDo('public_reports', 'read', 'global')) {
                return;
            }
        } elseif ($this->permissions->allowsForCampaign($user, 'public_reports', 'read', $report->campaign)) {
            return;
        }
        abort(404);
    }

    private function ensureCanWrite(Request $request, ?int $campaignId, string $action): void
    {
        $user = $request->user();
        if ($campaignId === null) {
            if (!$user->canDo('public_reports', $action, 'global')) {
                abort(403, 'Missing permission: public_reports:'.$action);
            }
            return;
        }
        $campaign = Campaign::findOrFail($campaignId);
        if (!$this->permissions->allowsForCampaign($user, 'public_reports', $action, $campaign)) {
            if ($this->permissions->allowsForCampaign($user, 'public_reports', 'read', $campaign)) {
                abort(403, 'Missing permission: public_reports:'.$action);
            }
            abort(404);
        }
    }

    private function rules(?PublicReport $report = null): array
    {
        $unique = Rule::unique('public_reports', 'slug');
        if ($report) {
            $unique = $unique->ignore($report->id);
        }
        return [
            'slug' => ['required', 'string', 'max:160', 'regex:/^[a-z0-9\-]+$/', $unique],
            'campaign_id' => ['nullable', 'integer', 'exists:campaigns,id'],
            'period_start' => ['required', 'date'],
            'period_end' => ['required', 'date', 'after_or_equal:period_start'],
        ];
    }

    private function formData(PublicReport $report): array
    {
        return [
            'report' => $report,
            'campaigns' => Campaign::query()->with('translations')->orderByDesc('id')->get(),
            'values' => $this->translationFormData($report, self::FIELDS),
        ];
    }
}
