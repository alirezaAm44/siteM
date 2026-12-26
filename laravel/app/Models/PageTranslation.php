<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PageTranslation extends Model
{
    protected $fillable = [
        'content_page_id', 'locale', 'title', 'body',
        'meta_title', 'meta_description', 'translation_status', 'is_manual_locked',
    ];

    protected function casts(): array
    {
        return ['is_manual_locked' => 'boolean'];
    }

    public function page(): BelongsTo
    {
        return $this->belongsTo(ContentPage::class, 'content_page_id');
    }
}
