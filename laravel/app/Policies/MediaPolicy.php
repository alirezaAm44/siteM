<?php
namespace App\Policies;

use App\Models\MediaAsset;
use App\Models\User;
use App\Services\PermissionService;

class MediaPolicy
{
    public function __construct(private readonly PermissionService $permissions)
    {
    }

    public function download(User $user, MediaAsset $asset): bool
    {
        if ($asset->isPublic()) {
            return $user->canDoAnyScope('media', 'read');
        }
        if ($user->id === $asset->uploaded_by) {
            return true;
        }
        // NOTE: a global media:read grant does NOT unlock private files.
        // Private media stays with its uploader or document-rights holders.
        // Private financial documents are governed by financial_documents:read,
        // campaign-scoped (parity with the original model).
        if ($asset->campaign_id !== null) {
            $campaign = $asset->campaign;
            if ($campaign !== null
                && $this->permissions->allowsForCampaign($user, 'financial_documents', 'read', $campaign)) {
                return true;
            }
        }
        return false;
    }

    public function delete(User $user, MediaAsset $asset): bool
    {
        return $user->canDoAnyScope('media', 'delete');
    }
}
