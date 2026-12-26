<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CampaignSeries extends Model
{
    protected $table = 'campaign_series';

    protected $fillable = ['slug', 'name_fa', 'name_en', 'name_ar', 'sort_order', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(Campaign::class, 'series_id');
    }

    public function nameFor(?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        $value = $this->{'name_'.$locale} ?? null;
        return $value ?: $this->name_fa;
    }
}
