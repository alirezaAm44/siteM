<?php
namespace App\Models;

use App\Models\Concerns\HasLocalizedContent;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Campaign extends Model
{
    use HasLocalizedContent;

    public const STATUS_DRAFT = 'draft';
    public const STATUS_PUBLISHED = 'published';
    public const STATUS_ARCHIVED = 'archived';

    protected $fillable = [
        'series_id', 'category_id', 'slug', 'status', 'featured', 'sort_order',
        'goal_amount_minor', 'currency', 'cover_media_id', 'starts_at', 'ends_at',
        'published_at', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'featured' => 'boolean',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'published_at' => 'datetime',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function series(): BelongsTo
    {
        return $this->belongsTo(CampaignSeries::class, 'series_id');
    }

    public function coverMedia(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'cover_media_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function translations(): HasMany
    {
        return $this->hasMany(CampaignTranslation::class);
    }

    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function adjustments(): HasMany
    {
        return $this->hasMany(FinancialAdjustment::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(CampaignDocument::class);
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    public function isPublished(): bool
    {
        return $this->status === self::STATUS_PUBLISHED;
    }

    /** Sum of successful donations (minor units). Uses loaded sum if present. */
    public function confirmedMinor(): int
    {
        if (isset($this->donations_sum_amount_minor)) {
            return (int) $this->donations_sum_amount_minor;
        }
        return (int) $this->donations()->where('status', 'successful')->sum('amount_minor');
    }

    public function adjustmentsMinor(): int
    {
        if (isset($this->financial_adjustments_sum_amount_minor)) {
            return (int) $this->financial_adjustments_sum_amount_minor;
        }
        return (int) $this->adjustments()->sum('amount_minor');
    }

    public function approvedExpensesMinor(): int
    {
        if (isset($this->expenses_sum_amount_minor)) {
            return (int) $this->expenses_sum_amount_minor;
        }
        return (int) $this->expenses()->where('status', 'approved')->sum('amount_minor');
    }

    /** Confirmed funds available = donations + adjustments − approved expenses. */
    public function balanceMinor(): int
    {
        return $this->confirmedMinor() + $this->adjustmentsMinor() - $this->approvedExpensesMinor();
    }

    public function progressPercent(): float
    {
        if (!$this->goal_amount_minor) {
            return 0.0;
        }
        return min(100.0, max(0.0, $this->confirmedMinor() / $this->goal_amount_minor * 100));
    }
}
