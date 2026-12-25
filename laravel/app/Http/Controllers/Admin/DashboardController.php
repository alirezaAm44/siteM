<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Campaign;
use App\Models\ContactMessage;
use App\Models\Donation;
use App\Models\Expense;
use App\Services\PermissionService;
use Illuminate\Http\Request;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function __construct(private readonly PermissionService $permissions)
    {
    }

    public function __invoke(Request $request): View
    {
        $user = $request->user();

        $campaignIds = $user->is_super_admin
            ? null
            : $this->permissions->scopedCampaignIds($user, 'campaigns', 'read');
        $campaignQuery = Campaign::query();
        if ($campaignIds !== null) {
            $campaignQuery->whereIn('id', $campaignIds);
        }

        $donationIds = $user->is_super_admin
            ? null
            : $this->permissions->scopedCampaignIds($user, 'donations', 'read');
        $donationQuery = Donation::query()->where('status', Donation::STATUS_SUCCESSFUL);
        if ($donationIds !== null) {
            $donationQuery->whereIn('campaign_id', $donationIds);
        }

        $expenseIds = $user->is_super_admin
            ? null
            : $this->permissions->scopedCampaignIds($user, 'expenses', 'read');
        $pendingQuery = Expense::query()->where('status', Expense::STATUS_PENDING);
        if ($expenseIds !== null) {
            $pendingQuery->whereIn('campaign_id', $expenseIds);
        }

        $auditQuery = AuditLog::query()->with('actor')->latest('id');
        if (!$user->is_super_admin && $user->canDoAnyScope('audit_logs', 'read')) {
            $auditIds = $this->permissions->scopedCampaignIds($user, 'audit_logs', 'read');
            if ($auditIds !== null) {
                $auditQuery->where(function ($q) use ($auditIds, $user) {
                    $q->whereIn('campaign_id', $auditIds)
                        ->orWhere('actor_user_id', $user->id);
                });
            }
        } elseif (!$user->is_super_admin) {
            $auditQuery->where('actor_user_id', $user->id);
        }

        return view('admin.dashboard', [
            'campaignsCount' => $campaignQuery->count(),
            'publishedCount' => (clone $campaignQuery)->published()->count(),
            'donationsMinor' => (int) $donationQuery->sum('amount_minor'),
            'pendingExpenses' => $pendingQuery->count(),
            'unreadContacts' => ContactMessage::query()->where('is_read', false)->count(),
            'recentAudit' => $auditQuery->take(10)->get(),
        ]);
    }
}
