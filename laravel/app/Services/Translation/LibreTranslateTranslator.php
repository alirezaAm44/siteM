<?php
namespace App\Services\Translation;

use App\Contracts\Translator;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Self-hosted LibreTranslate (Argos Translate models, offline MT).
 *
 * Run it on your own server (needs ~4 GB RAM minimum, 8 GB recommended;
 * it is a Python/CTranslate2 service and cannot run on PHP shared
 * hosting). Models exist for fa, en and ar; fa→ar may pivot through
 * English. Quality is below Google/Azure, which is acceptable here
 * because every machine draft still passes human review before publish.
 * Never expose it publicly without LT_API_KEYS=true.
 */
class LibreTranslateTranslator implements Translator
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly string $apiKey = '',
    ) {
    }

    public function name(): string
    {
        return 'libretranslate-self-hosted';
    }

    public function translate(string $text, string $sourceLocale, string $targetLocale): string
    {
        if (trim($text) === '') {
            return $text;
        }
        if (trim($this->baseUrl) === '') {
            throw new TranslationNotConfiguredException('AI_TRANSLATION_LIBRE_BASE_URL is empty.');
        }

        $payload = [
            'q' => $text,
            'source' => $sourceLocale,
            'target' => $targetLocale,
            'format' => 'text',
        ];
        if ($this->apiKey !== '') {
            $payload['api_key'] = $this->apiKey;
        }

        try {
            $response = Http::timeout(60)
                ->acceptJson()
                ->post(rtrim($this->baseUrl, '/').'/translate', $payload);
        } catch (Throwable $e) {
            throw new TranslationProviderException('Translation provider unreachable: '.$e->getMessage(), 0, $e);
        }

        if (!$response->successful()) {
            $message = (string) ($response->json('error') ?? $response->json('message') ?? '');
            throw new TranslationProviderException(
                'Translation provider returned HTTP '.$response->status().
                ($message !== '' ? ': '.mb_substr($message, 0, 200) : '.')
            );
        }

        $translated = $response->json('translatedText');
        if (!is_string($translated) || trim($translated) === '') {
            throw new TranslationProviderException('Translation provider returned an empty result.');
        }

        return trim($translated);
    }
}
