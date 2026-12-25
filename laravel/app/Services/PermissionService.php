<?php
namespace App\Services;

use App\Models\Campaign;
use App\Models\User;
use App\Support\PermissionCatalog;

/**
 * Deny-by-default authorisation over permission grants.
 *
 * Scope containment: a `global` grant covers everything; a `series` or
 * `category` grant covers campaigns inside that series/category; a
 * `campaign` grant covers exactly that campaign.
 */
class PermissionService
{
    /** Exact check with optional scope (scopeType/scopeId of the target). */
    public function allows(User $user, string $resource, string $action, ?string $scopeType = null, $scopeId = null): bool
    {
        foreach ($this->grantsOf($user) as $grant) {
            if ($grant->resource !== $resource || $grant->action !== $action) {
                continue;
            }
            if ($grant->scope_type === 'global') {
                return true;
            }
            if ($scopeType !== null && $grant->scope_type === $scopeType && (string) $grant->scope_id === (string) $scopeId) {
                return true;
            }
        }
        return false;
    }

    /** True when the user holds the permission in ANY scope (list endpoints). */
    public function allowsAnyScope(User $user, string $resource, string $action): bool
    {
        foreach ($this->grantsOf($user) as $grant) {
            if ($grant->resource === $resource && $grant->action === $action) {
                return true;
            }
        }
        return false;
    }

    /** Campaign-level check with containment (global > series/category > campaign). */
    public function allowsForCampaign(User $user, string $resource, string $action, Campaign $campaign): bool
    {
        foreach ($this->grantsOf($user) as $grant) {
            if ($grant->resource !== $resource || $grant->action !== $action) {
                continue;
            }
            if ($this->grantCoversCampaign($grant, $campaign)) {
                return true;
            }
        }
        return false;
    }

    public function grantCoversCampaign(object $grant, Campaign $campaign): bool
    {
        return match ($grant->scope_type) {
            'global' => true,
            'campaign' => (int) $grant->scope_id === (int) $campaign->id,
            'series' => $campaign->series_id !== null && (int) $grant->scope_id === (int) $campaign->series_id,
            'category' => $campaign->category_id !== null && (int) $grant->scope_id === (int) $campaign->category_id,
            default => false,
        };
    }

    /**
     * Campaign ids the user may act on for a scoped resource.
     * Returns null for "all campaigns" (global grant), [] for none.
     */
    public function scopedCampaignIds(User $user, string $resource, string $action): ?array
    {
        $campaignIds = [];
        $seriesIds = [];
        $categoryIds = [];
        $hasAny = false;
        foreach ($this->grantsOf($user) as $grant) {
            if ($grant->resource !== $resource || $grant->action !== $action) {
                continue;
            }
            $hasAny = true;
            if ($grant->scope_type === 'global') {
                return null;
            }
            if ($grant->scope_type === 'campaign') {
                $campaignIds[] = (int) $grant->scope_id;
            } elseif ($grant->scope_type === 'series') {
                $seriesIds[] = (int) $grant->scope_id;
            } elseif ($grant->scope_type === 'category') {
                $categoryIds[] = (int) $grant->scope_id;
            }
        }
        if (!$hasAny) {
            return [];
        }
        if ($seriesIds !== [] || $categoryIds !== []) {
            $query = Campaign::query()->select('id');
            $query->where(function ($q) use ($campaignIds, $seriesIds, $categoryIds) {
                if ($campaignIds !== []) {
                    $q->orWhereIn('id', $campaignIds);
                }
                if ($seriesIds !== []) {
                    $q->orWhereIn('series_id', $seriesIds);
                }
                if ($categoryIds !== []) {
                    $q->orWhereIn('category_id', $categoryIds);
                }
            });
            return $query->pluck('id')->map(fn ($id) => (int) $id)->all();
        }
        return array_values(array_unique($campaignIds));
    }

    /** Whether the user can see (read) a campaign in admin surfaces. */
    public function canReadCampaign(User $user, Campaign $campaign): bool
    {
        return $this->allowsForCampaign($user, 'campaigns', 'read', $campaign);
    }

    public function canManagePermissions(User $user): bool
    {
        return $this->allows($user, 'users', 'manage_permissions', 'global');
    }

    /**
     * Grants currently held, preferring the loaded relation.
     * @return \Illuminate\Support\Collection
     */
    protected function grantsOf(User $user)
    {
        if (!$user->relationLoaded('permissionGrants')) {
            $user->load('permissionGrants');
        }
        return $user->permissionGrants;
    }
}
