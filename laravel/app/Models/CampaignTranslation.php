<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CampaignTranslation extends Model
{
    protected $fillable = [
        'campaign_id', 'locale', 'title', 'short_description', 'description',
        'meta_title', 'meta_description', 'translation_status', 'is_manual_locked',
    ];

    protected function casts(): array
    {
        return ['is_manual_locked' => 'boolean'];
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }
}
