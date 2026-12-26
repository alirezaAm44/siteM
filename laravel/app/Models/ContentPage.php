<?php
namespace App\Models;

use App\Models\Concerns\HasLocalizedContent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ContentPage extends Model
{
    use HasLocalizedContent;

    protected $fillable = ['slug', 'status', 'sort_order'];

    public function translations(): HasMany
    {
        return $this->hasMany(PageTranslation::class, 'content_page_id');
    }
}
