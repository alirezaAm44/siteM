<?php
namespace App\Policies;

use App\Models\Expense;
use App\Models\User;
use App\Services\PermissionService;

class ExpensePolicy
{
    public function __construct(private readonly PermissionService $permissions)
    {
    }

    public function viewAny(User $user): bool
    {
        return $user->canDoAnyScope('expenses', 'read');
    }

    public function create(User $user): bool
    {
        return $user->canDoAnyScope('expenses', 'create');
    }

    public function update(User $user, Expense $expense): bool
    {
        return $expense->campaign !== null
            && $this->permissions->allowsForCampaign($user, 'expenses', 'update', $expense->campaign);
    }

    public function approve(User $user, Expense $expense): bool
    {
        if ($expense->campaign === null) {
            return false;
        }
        if (!$this->permissions->allowsForCampaign($user, 'expenses', 'approve', $expense->campaign)) {
            return false;
        }
        // Maker-checker at the policy layer too (FinanceService re-enforces).
        return (int) $expense->created_by !== (int) $user->id
            && ($expense->submitted_by === null || (int) $expense->submitted_by !== (int) $user->id);
    }
}
