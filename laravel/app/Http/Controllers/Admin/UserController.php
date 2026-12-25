<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\PermissionGrant;
use App\Models\User;
use App\Services\AuditService;
use App\Support\PermissionCatalog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class UserController extends Controller
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function index(Request $request): View
    {
        $users = User::query()
            ->withCount('permissionGrants')
            ->orderBy('display_name')
            ->paginate(25);
        return view('admin.users.index', ['users' => $users]);
    }

    public function create(): View
    {
        return view('admin.users.form', [
            'user' => new User(['status' => 'active', 'locale' => 'fa']),
            'catalog' => PermissionCatalog::CATALOG,
            'presets' => PermissionCatalog::PRESETS,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'display_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:12', 'confirmed'],
            'status' => ['required', Rule::in(['active', 'disabled'])],
            'locale' => ['required', Rule::in(['fa', 'ar', 'en'])],
            'is_super_admin' => ['nullable', 'boolean'],
        ]);

        $isSuper = $request->boolean('is_super_admin');
        if ($isSuper && !$request->user()->is_super_admin) {
            abort(403, 'Only a super admin can create another super admin.');
        }

        $user = User::create([
            'display_name' => $data['display_name'],
            'email' => strtolower($data['email']),
            'password' => $data['password'],
            'status' => $data['status'],
            'locale' => $data['locale'],
            'is_super_admin' => $isSuper,
        ]);

        $this->syncGrants($request, $user);
        $this->audit->log('user.created', User::class, $user->id, ['email' => $user->email]);
        return redirect()->route('admin.users.index')->with('status', 'User created.');
    }

    public function edit(User $user): View
    {
        $user->load('permissionGrants');
        return view('admin.users.form', [
            'user' => $user,
            'catalog' => PermissionCatalog::CATALOG,
            'presets' => PermissionCatalog::PRESETS,
        ]);
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $data = $request->validate([
            'display_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:12', 'confirmed'],
            'status' => ['required', Rule::in(['active', 'disabled'])],
            'locale' => ['required', Rule::in(['fa', 'ar', 'en'])],
            'is_super_admin' => ['nullable', 'boolean'],
        ]);

        $isSuper = $request->boolean('is_super_admin');
        if (($user->is_super_admin !== $isSuper) && !$request->user()->is_super_admin) {
            abort(403, 'Only a super admin can change super-admin status.');
        }
        if ($user->id === $request->user()->id && $user->is_super_admin && !$isSuper) {
            return back()->withErrors(['is_super_admin' => 'You cannot demote yourself.']);
        }

        $user->forceFill([
            'display_name' => $data['display_name'],
            'email' => strtolower($data['email']),
            'status' => $data['status'],
            'locale' => $data['locale'],
            'is_super_admin' => $isSuper,
        ]);
        if (!empty($data['password'])) {
            $user->password = $data['password'];
        }
        $user->save();

        $this->audit->log('user.updated', User::class, $user->id, ['email' => $user->email]);
        return redirect()->route('admin.users.index')->with('status', 'User updated.');
    }

    /** Replace the user's grant set (users:manage_permissions only). */
    public function syncGrantsEndpoint(Request $request, User $user): RedirectResponse
    {
        $this->syncGrants($request, $user);
        $this->audit->log('user.grants_updated', User::class, $user->id, [
            'grants_count' => $user->permissionGrants()->count(),
        ]);
        return back()->with('status', 'Permissions updated.');
    }

    public function resetMfa(Request $request, User $user): RedirectResponse
    {
        if ($user->mfa !== null) {
            $user->mfa->backupCodes()->delete();
            $user->mfa->delete();
        }
        $request->session()->forget('mfa_verified');
        $this->audit->log('user.mfa_reset', User::class, $user->id);
        return back()->with('status', 'MFA reset for this user.');
    }

    private function syncGrants(Request $request, User $user): void
    {
        $request->validate([
            'grants' => ['nullable', 'array'],
            'grants.*.resource' => ['required', 'string'],
            'grants.*.action' => ['required', 'string'],
            'grants.*.scope_type' => ['nullable', 'string', Rule::in(['global', 'category', 'series', 'campaign'])],
            'grants.*.scope_id' => ['nullable', 'integer'],
        ]);

        $actor = $request->user();
        $incoming = collect($request->input('grants', []))
            ->filter(fn ($g) => !empty($g['resource']) && !empty($g['action']));

        // Validate catalogue + escalation guard: the actor may only assign
        // permissions they themselves hold at equal-or-wider scope
        // (global holders of manage_permissions may assign anything).
        $normalized = [];
        foreach ($incoming as $grant) {
            $resource = (string) $grant['resource'];
            $action = (string) $grant['action'];
            $scopeType = (string) ($grant['scope_type'] ?? 'global');
            $scopeId = $scopeType === 'global' ? null : (isset($grant['scope_id']) ? (int) $grant['scope_id'] : null);

            if (!PermissionCatalog::isValid($resource, $action)) {
                abort(422, 'Unknown permission: '.$resource.':'.$action);
            }
            if ($scopeType !== 'global' && $scopeId === null) {
                abort(422, 'scope_id is required for scoped grants.');
            }
            if ($scopeType !== 'global' && !PermissionCatalog::isScoped($resource)) {
                abort(422, $resource.':'.$action.' does not support scoped grants.');
            }
            if (!$actor->is_super_admin) {
                $covers = $actor->canDo($resource, $action, 'global')
                    || ($scopeType !== 'global' && $actor->canDo($resource, $action, $scopeType, $scopeId));
                if (!$covers) {
                    abort(403, 'You cannot grant a permission you do not hold: '.$resource.':'.$action);
                }
            }
            $normalized[] = [
                'resource' => $resource,
                'action' => $action,
                'scope_type' => $scopeType,
                'scope_id' => $scopeId,
            ];
        }

        // Self-lockout guard.
        if ($actor !== null && $actor->id === $user->id && !$actor->is_super_admin) {
            $keepsManage = collect($normalized)->contains(
                fn ($g) => $g['resource'] === 'users' && $g['action'] === 'manage_permissions' && $g['scope_type'] === 'global'
            );
            if (!$keepsManage) {
                abort(422, 'You cannot remove your own permission-management right.');
            }
        }

        PermissionGrant::where('user_id', $user->id)->delete();
        foreach ($normalized as $grant) {
            PermissionGrant::create($grant + [
                'user_id' => $user->id,
                'granted_by' => $actor?->id,
            ]);
        }
        $user->unsetRelation('permissionGrants');
    }
}
