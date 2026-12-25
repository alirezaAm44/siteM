<?php
namespace App\Http\Controllers\Admin\Concerns;

use App\Services\SanitizeService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

/**
 * Shared handling for per-locale translation sub-forms (fa/en/ar tabs).
 * Request fields are named {field}_{locale}; the fa row is the source.
 */
trait ManagesTranslations
{
    /** @param string[] $fields */
    protected function translationRules(array $fields, bool $requireSourceTitle = true): array
    {
        $rules = [];
        foreach (['fa', 'ar', 'en'] as $locale) {
            foreach ($fields as $field) {
                $required = $requireSourceTitle && $field === 'title' && $locale === 'fa';
                $rules[$field.'_'.$locale] = [
                    $required ? 'required' : 'nullable',
                    'string',
                    'max:'.($field === 'title' ? 512 : 20000),
                ];
            }
        }
        return $rules;
    }

    /**
     * Persist fa/ar/en rows from validated input.
     * Human-typed ar/en become manual + locked; fa is the source row.
     *
     * @param string[] $fields @param string[] $htmlFields
     */
    protected function syncTranslations(Model $entity, string $relation, array $data, array $fields, array $htmlFields = []): void
    {
        $sanitizer = app(SanitizeService::class);
        foreach (['fa', 'ar', 'en'] as $locale) {
            $values = [];
            $any = false;
            foreach ($fields as $field) {
                $key = $field.'_'.$locale;
                $value = $data[$key] ?? null;
                if ($value !== null && $value !== '') {
                    $any = true;
                }
                if (in_array($field, $htmlFields, true)) {
                    $value = $sanitizer->clean($value === null ? null : (string) $value);
                }
                $values[$field] = $value;
            }
            if (!$any && $entity->translationFor($locale) === null) {
                continue;
            }
            if ($locale === 'fa') {
                $values['translation_status'] = 'source';
                $values['is_manual_locked'] = false;
            } else {
                $values['translation_status'] = 'manual';
                $values['is_manual_locked'] = true;
            }
            $entity->{$relation}()->updateOrCreate(
                ['locale' => $locale],
                $values + ['locale' => $locale]
            );
        }
        $entity->load('translations');
    }

    /** Flatten existing translation rows into {field}_{locale} values for forms. */
    protected function translationFormData(Model $entity, array $fields): array
    {
        $out = [];
        foreach (['fa', 'ar', 'en'] as $locale) {
            $row = $entity->translationFor($locale);
            foreach ($fields as $field) {
                $out[$field.'_'.$locale] = $row?->{$field};
            }
        }
        return $out;
    }

    protected function sourceLocale(Request $request): string
    {
        $locale = (string) $request->input('source_locale', 'fa');
        return in_array($locale, ['fa', 'ar', 'en'], true) ? $locale : 'fa';
    }
}
