<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class UserMfa extends Model
{
    protected $table = 'user_mfa';

    protected $fillable = ['user_id', 'secret_encrypted', 'confirmed_at', 'enabled_at', 'last_used_at'];

    protected function casts(): array
    {
        return [
            'confirmed_at' => 'datetime',
            'enabled_at' => 'datetime',
            'last_used_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function backupCodes(): HasMany
    {
        return $this->hasMany(UserMfaBackupCode::class, 'user_mfa_id');
    }

    public function isEnabled(): bool
    {
        return $this->enabled_at !== null;
    }
}
