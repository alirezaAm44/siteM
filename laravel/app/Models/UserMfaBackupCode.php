<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserMfaBackupCode extends Model
{
    protected $fillable = ['user_mfa_id', 'code_hash', 'used_at'];

    protected function casts(): array
    {
        return ['used_at' => 'datetime'];
    }

    public function mfa(): BelongsTo
    {
        return $this->belongsTo(UserMfa::class, 'user_mfa_id');
    }
}
