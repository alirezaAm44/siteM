<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TranslationJob extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_DRAFT = 'draft';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_FAILED = 'failed';
    public const STATUS_APPLIED = 'applied';

    protected $fillable = [
        'entity_type', 'entity_id', 'source_locale', 'target_locale', 'source_hash',
        'translated_payload', 'status', 'provider', 'error', 'created_by',
        'reviewed_by', 'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'translated_payload' => 'array',
            'reviewed_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
