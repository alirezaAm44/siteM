<?php
namespace App\Policies;

use App\Models\Campaign;
use App\Models\User;
use App\Services\PermissionService;

class CampaignPolicy
{
    public function __construct(private readonly PermissionService $permissions)
    {
    }

    public function viewAny(User $user): bool
    {
        return $user->canDoAnyScope('campaigns', 'read');
    }

    /** Read access for admin surfaces (controllers mask unreadable with 404). */
    public function view(User $user, Campaign $campaign): bool
    {
        return $this->permissions->allowsForCampaign($user, 'campaigns', 'read', $campaign);
    }

    public function create(User $user): bool
    {
        return $user->canDoAnyScope('campaigns', 'create');
    }

    public function update(User $user, Campaign $campaign): bool
    {
        return $this->permissions->allowsForCampaign($user, 'campaigns', 'update', $campaign);
    }

    public function delete(User $user, Campaign $campaign): bool
    {
        return $this->permissions->allowsForCampaign($user, 'campaigns', 'delete', $campaign);
    }

    public function publish(User $user, Campaign $campaign): bool
    {
        return $this->permissions->allowsForCampaign($user, 'campaigns', 'publish', $campaign);
    }
}
