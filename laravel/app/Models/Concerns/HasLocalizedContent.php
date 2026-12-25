<?php
namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Model;

/**
 * Shared behaviour for entities whose textual content lives in per-locale
 * translation rows (campaigns, news, pages, public reports).
 *
 * Parity with the original §7 multilingual pattern:
 *  - `fa` is the source locale;
 *  - machine translations (status `machine`) are drafts and are NOT served
 *    publicly until reviewed (`machine_reviewed`) or hand-written (`manual`);
 *  - public reads fall back locale → fa → en → ar.
 */
trait HasLocalizedContent
{
    public const PUBLIC_TRANSLATION_STATUSES = ['source', 'manual', 'machine_reviewed'];
    public const LOCALE_FALLBACK_CHAIN = ['fa', 'en', 'ar'];

    /** Raw translation row for a locale (admin/editing use), or null. */
    public function translationFor(string $locale): ?Model
    {
        foreach ($this->translations as $row) {
            if ($row->locale === $locale) {
                return $row;
            }
        }
        return null;
    }

    /** Publicly servable translation row (status-filtered, with fallback). */
    public function localizedTranslation(?string $locale = null): ?Model
    {
        $locale = $locale ?: app()->getLocale();
        $byLocale = [];
        foreach ($this->translations as $row) {
            $byLocale[$row->locale] = $row;
        }
        $chain = array_values(array_unique(array_merge(
            [$locale],
            self::LOCALE_FALLBACK_CHAIN
        )));
        foreach ($chain as $candidate) {
            $row = $byLocale[$candidate] ?? null;
            if ($row !== null && in_array($row->translation_status, self::PUBLIC_TRANSLATION_STATUSES, true)) {
                return $row;
            }
        }
        return null;
    }

    public function loc(string $field, ?string $locale = null): ?string
    {
        $row = $this->localizedTranslation($locale);
        if ($row === null) {
            return null;
        }
        $value = $row->{$field} ?? null;
        return $value === null ? null : (string) $value;
    }
}
