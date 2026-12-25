<?php
namespace App\Services\Translation;

use App\Contracts\Translator;

/**
 * Used when AI_TRANSLATION_DRIVER is not configured. Always throws —
 * the system must never invent a translation.
 */
class NullTranslator implements Translator
{
    public function name(): string
    {
        return 'null';
    }

    public function translate(string $text, string $sourceLocale, string $targetLocale): string
    {
        throw new TranslationNotConfiguredException(
            'AI translation is not configured (set AI_TRANSLATION_DRIVER, AI_TRANSLATION_API_KEY, AI_TRANSLATION_MODEL).'
        );
    }
}
