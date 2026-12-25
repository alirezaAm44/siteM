<?php
namespace App\Services\Translation;

use App\Contracts\Translator;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Google Cloud Translation API (Basic / v2).
 *
 * Free allowance: the first 500,000 characters per month are free
 * (applied as a $10/month credit shared with Advanced; overage is
 * $20 per million characters). A billing account must be enabled even
 * to use the free allowance. Set a daily quota cap in Google Cloud
 * Console to guarantee you can never overspend accidentally.
 */
class GoogleTranslateTranslator implements Translator
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $baseUrl = 'https://translation.googleapis.com/language/translate/v2',
    ) {
    }

    public function name(): string
    {
        return 'google-cloud-translation';
    }

    public function translate(string $text, string $sourceLocale, string $targetLocale): string
    {
        if (trim($text) === '') {
            return $text;
        }
        if ($this->apiKey === '') {
            throw new TranslationNotConfiguredException(
                'AI_TRANSLATION_GOOGLE_API_KEY is empty (Google Cloud billing must also be enabled).'
            );
        }

        try {
            $response = Http::timeout(45)
                ->acceptJson()
                ->post($this->baseUrl.'?key='.urlencode($this->apiKey), [
                    'q' => $text,
                    'source' => $sourceLocale,
                    'target' => $targetLocale,
                    'format' => 'text',
                ]);
        } catch (Throwable $e) {
            throw new TranslationProviderException('Translation provider unreachable: '.$e->getMessage(), 0, $e);
        }

        if (!$response->successful()) {
            $message = (string) ($response->json('error.message') ?? '');
            throw new TranslationProviderException(
                'Translation provider returned HTTP '.$response->status().
                ($message !== '' ? ': '.mb_substr($message, 0, 200) : '.')
            );
        }

        $translated = $response->json('data.translations.0.translatedText');
        if (!is_string($translated) || trim($translated) === '') {
            throw new TranslationProviderException('Translation provider returned an empty result.');
        }

        return html_entity_decode(trim($translated), ENT_QUOTES, 'UTF-8');
    }
}
