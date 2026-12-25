<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Donation extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_SUCCESSFUL = 'successful';
    public const STATUS_FAILED = 'failed';

    public const METHOD_MANUAL = 'manual';
    public const METHOD_GATEWAY = 'gateway';

    protected $fillable = [
        'campaign_id', 'donor_name', 'donor_phone', 'donor_email', 'amount_minor',
        'currency', 'method', 'status', 'reference_code', 'gateway_ref',
        'idempotency_key', 'is_anonymous', 'note', 'recorded_by', 'confirmed_at',
    ];

    protected function casts(): array
    {
        return [
            'is_anonymous' => 'boolean',
            'confirmed_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Donation $donation) {
            if (empty($donation->reference_code)) {
                $donation->reference_code = 'MKD'.now()->format('YmdHis')
                    .Str::upper(Str::random(6));
            }
        });
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(PaymentAttempt::class);
    }

    public function displayDonorName(): string
    {
        if ($this->is_anonymous || !$this->donor_name) {
            return __('site.anonymous_donor');
        }
        return $this->donor_name;
    }
}
