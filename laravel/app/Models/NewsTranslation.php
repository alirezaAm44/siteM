<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NewsTranslation extends Model
{
    protected $fillable = [
        'news_post_id', 'locale', 'title', 'excerpt', 'body',
        'meta_title', 'meta_description', 'translation_status', 'is_manual_locked',
    ];

    protected function casts(): array
    {
        return ['is_manual_locked' => 'boolean'];
    }

    public function post(): BelongsTo
    {
        return $this->belongsTo(NewsPost::class, 'news_post_id');
    }
}
