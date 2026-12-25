<?php
namespace App\Policies;

use App\Models\Donation;
use App\Models\User;
use App\Services\PermissionService;

class DonationPolicy
{
    public function __construct(private readonly PermissionService $permissions)
    {
    }

    public function viewAny(User $user): bool
    {
        return $user->canDoAnyScope('donations', 'read');
    }

    /** Sensitive donor fields (phone/email) require donations:read_sensitive. */
    public function viewSensitive(User $user, ?Donation $donation = null): bool
    {
        if ($donation === null || $donation->campaign === null) {
            return $user->canDo('donations', 'read_sensitive', 'global');
        }
        return $this->permissions->allowsForCampaign($user, 'donations', 'read_sensitive', $donation->campaign);
    }
}
