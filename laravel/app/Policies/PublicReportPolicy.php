<?php
namespace App\Policies;

use App\Models\PublicReport;
use App\Models\User;
use App\Services\PermissionService;

class PublicReportPolicy
{
    public function __construct(private readonly PermissionService $permissions)
    {
    }

    public function viewAny(User $user): bool
    {
        return $user->canDoAnyScope('public_reports', 'read')
            || $user->canDoAnyScope('financial_reports', 'read');
    }

    public function create(User $user): bool
    {
        return $user->canDoAnyScope('public_reports', 'create')
            || $user->canDoAnyScope('financial_reports', 'create');
    }

    public function update(User $user, PublicReport $report): bool
    {
        if ($report->campaign_id === null) {
            return $user->canDo('public_reports', 'update', 'global');
        }
        return $this->permissions->allowsForCampaign($user, 'public_reports', 'update', $report->campaign);
    }

    public function approve(User $user, PublicReport $report): bool
    {
        if ($report->campaign_id === null) {
            return $user->canDo('public_reports', 'approve', 'global');
        }
        return $this->permissions->allowsForCampaign($user, 'public_reports', 'approve', $report->campaign);
    }

    public function publish(User $user, PublicReport $report): bool
    {
        if ($report->campaign_id === null) {
            return $user->canDo('public_reports', 'publish', 'global');
        }
        return $this->permissions->allowsForCampaign($user, 'public_reports', 'publish', $report->campaign);
    }
}
