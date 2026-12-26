<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PermissionGrant extends Model
{
    public const SCOPES = ['global', 'category', 'series', 'campaign'];

    protected $fillable = ['user_id', 'resource', 'action', 'scope_type', 'scope_id', 'granted_by'];

    protected function casts(): array
    {
        return ['scope_id' => 'integer'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function granter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'granted_by');
    }

    public function label(): string
    {
        return $this->resource.':'.$this->action;
    }
}
