<?php
namespace App\Services;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

class SettingsService
{
    /** Keys exposed to the public site/API (parity with the original build). */
    public const PUBLIC_KEYS = [
        'siteName', 'tagline', 'contactEmail', 'contactPhone',
        'address', 'socialLinks', 'heroSlogan',
    ];

    private const CACHE_KEY = 'miandar.settings.all';

    public function all(): array
    {
        $rows = Cache::remember(self::CACHE_KEY, null, function () {
            return Setting::query()->get()->pluck('value', 'key')->all();
        });
        return is_array($rows) ? $rows : [];
    }

    public function get(string $key, $default = null)
    {
        $all = $this->all();
        return $all[$key] ?? $default;
    }

    /** Resolve a possibly-localized setting value for a locale. */
    public function localized(string $key, ?string $locale = null)
    {
        $value = $this->get($key);
        $locale = $locale ?: app()->getLocale();
        if (is_array($value) && (isset($value['fa']) || isset($value['en']) || isset($value['ar']))) {
            return $value[$locale] ?? $value['fa'] ?? $value['en'] ?? $value['ar'] ?? null;
        }
        return $value;
    }

    public function set(string $key, $value, ?User $updatedBy = null, bool $isPublic = false): Setting
    {
        $setting = Setting::updateOrCreate(
            ['key' => $key],
            ['value' => $value, 'is_public' => $isPublic, 'updated_by' => $updatedBy?->id]
        );
        Cache::forget(self::CACHE_KEY);
        return $setting;
    }

    public function publicValues(): array
    {
        $all = $this->all();
        $out = [];
        foreach (self::PUBLIC_KEYS as $key) {
            if (array_key_exists($key, $all)) {
                $out[$key] = $all[$key];
            }
        }
        return $out;
    }
}
