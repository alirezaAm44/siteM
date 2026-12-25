<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PublicReportTranslation extends Model
{
    protected $fillable = [
        'public_report_id', 'locale', 'title', 'summary',
        'translation_status', 'is_manual_locked',
    ];

    protected function casts(): array
    {
        return ['is_manual_locked' => 'boolean'];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(PublicReport::class, 'public_report_id');
    }
}
