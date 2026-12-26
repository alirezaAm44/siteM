<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\AuditService;
use App\Services\ExportService;
use App\Services\PermissionService;
use Illuminate\Http\Request;
use Illuminate\View\View;

class AuditAdminController extends Controller
{
    public function __construct(
        private readonly PermissionService $permissions,
        private readonly ExportService $exports,
        private readonly AuditService $audit,
    ) {
    }

    public function index(Request $request): View
    {
        $query = $this->scopedQuery($request);
        $this->applyFilters($query, $request);
        return view('admin.audit.index', [
            'logs' => $query->with('actor')->latest('id')->paginate(50)->withQueryString(),
            'filters' => $request->only(['action', 'actor_email', 'campaign_id', 'from', 'to']),
        ]);
    }

    public function export(Request $request): mixed
    {
        $query = $this->scopedQuery($request);
        $this->applyFilters($query, $request);
        $logs = $query->orderByDesc('id')->take(10000)->get();
        $this->audit->log('audit.exported', AuditLog::class, null, ['count' => $logs->count()]);
        return $this->exports->auditXlsx($logs);
    }

    private function scopedQuery(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $user = $request->user();
        $query = AuditLog::query();
        if (!$user->is_super_admin) {
            $ids = $this->permissions->scopedCampaignIds($user, 'audit_logs', 'read');
            if ($ids !== null) {
                $query->where(function ($q) use ($ids, $user) {
                    $q->whereIn('campaign_id', $ids)
                        ->orWhere('actor_user_id', $user->id);
                });
            }
        }
        return $query;
    }

    private function applyFilters($query, Request $request): void
    {
        if ($action = $request->query('action')) {
            $query->where('action', 'LIKE', '%'.$action.'%');
        }
        if ($email = $request->query('actor_email')) {
            $query->where('actor_email', 'LIKE', '%'.$email.'%');
        }
        if ($campaignId = $request->query('campaign_id')) {
            $query->where('campaign_id', $campaignId);
        }
        if ($from = $request->query('from')) {
            $query->whereDate('created_at', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $query->whereDate('created_at', '<=', $to);
        }
    }
}
