<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Category extends Model
{
    protected $fillable = ['slug', 'name_fa', 'name_en', 'name_ar', 'sort_order', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(Campaign::class);
    }

    public function nameFor(?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        $value = $this->{'name_'.$locale} ?? null;
        return $value ?: $this->name_fa;
    }
}
