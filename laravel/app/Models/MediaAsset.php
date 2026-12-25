<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaAsset extends Model
{
    protected $fillable = [
        'uuid', 'visibility', 'disk', 'path', 'original_name', 'mime', 'size_bytes',
        'width', 'height', 'alt_fa', 'alt_en', 'alt_ar', 'campaign_id', 'uploaded_by',
    ];

    protected static function booted(): void
    {
        static::creating(function (MediaAsset $media) {
            if (empty($media->uuid)) {
                $media->uuid = (string) Str::uuid();
            }
        });
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function isPublic(): bool
    {
        return $this->visibility === 'public';
    }

    public function isPrivate(): bool
    {
        return $this->visibility === 'private';
    }

    public function altFor(?string $locale = null): ?string
    {
        $locale = $locale ?: app()->getLocale();
        $value = $this->{'alt_'.$locale} ?? null;
        return $value ?: ($this->alt_fa ?? null);
    }

    /** Public URL (only meaningful for public assets on the public disk). */
    public function publicUrl(): ?string
    {
        if (!$this->isPublic()) {
            return null;
        }
        return Storage::disk($this->disk)->url($this->path);
    }
}
