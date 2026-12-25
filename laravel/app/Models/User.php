<?php
namespace App\Models;

use App\Services\PermissionService;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;

class User extends Authenticatable
{
    use HasFactory;

    protected $fillable = [
        'display_name', 'email', 'password', 'status', 'locale', 'is_super_admin',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'is_super_admin' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function permissionGrants(): HasMany
    {
        return $this->hasMany(PermissionGrant::class);
    }

    public function mfa(): HasOne
    {
        return $this->hasOne(UserMfa::class);
    }

    public function savedFilters(): HasMany
    {
        return $this->hasMany(SavedFilter::class);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function hasMfaEnabled(): bool
    {
        return $this->mfa !== null && $this->mfa->enabled_at !== null;
    }

    /**
     * Central authorisation check. Super admins bypass grant checks
     * (break-glass, always audited by callers). Everyone else is
     * deny-by-default via PermissionService.
     */
    public function canDo(string $resource, string $action, ?string $scopeType = null, $scopeId = null): bool
    {
        if ($this->is_super_admin) {
            return true;
        }
        return app(PermissionService::class)->allows($this, $resource, $action, $scopeType, $scopeId);
    }

    public function canDoAnyScope(string $resource, string $action): bool
    {
        if ($this->is_super_admin) {
            return true;
        }
        return app(PermissionService::class)->allowsAnyScope($this, $resource, $action);
    }
}
