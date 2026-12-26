<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SliderItem extends Model
{
    protected $fillable = [
        'media_id', 'link_url', 'caption_fa', 'caption_en', 'caption_ar', 'sort_order', 'is_active',
    ];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function media(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class);
    }

    public function captionFor(?string $locale = null): ?string
    {
        $locale = $locale ?: app()->getLocale();
        $value = $this->{'caption_'.$locale} ?? null;
        return $value ?: $this->caption_fa;
    }
}
