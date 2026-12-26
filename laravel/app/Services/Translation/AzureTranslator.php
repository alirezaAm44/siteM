<?php
namespace App\Services\Translation;

use App\Contracts\Translator;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Azure AI Translator (v3 REST).
 *
 * The free F0 resource includes 2 million characters per month
 * (standard translation) with no expiration; usage above the cap is
 * refused/throttled rather than billed, so F0 can never surprise-bill.
 * Paid S1 is $10 per million characters. F0 and S1 are separate
 * resources and cannot be combined. fa/ar/en are all supported.
 */
class AzureTranslator implements Translator
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $region = '',
        private readonly string $baseUrl = 'https://api.cognitive.microsofttranslator.com',
    ) {
    }

    public function name(): string
    {
        return 'azure-translator';
    }

    public function translate(string $text, string $sourceLocale, string $targetLocale): string
    {
        if (trim($text) === '') {
            return $text;
        }
        if ($this->apiKey === '') {
            throw new TranslationNotConfiguredException('AI_TRANSLATION_AZURE_API_KEY is empty.');
        }

        $url = rtrim($this->baseUrl, '/').'/translate?api-version=3.0'
            .'&from='.urlencode($sourceLocale)
            .'&to='.urlencode($targetLocale);

        $request = Http::timeout(45)
            ->acceptJson()
            ->withHeaders(['Ocp-Apim-Subscription-Key' => $this->apiKey]);
        if ($this->region !== '') {
            $request = $request->withHeaders(['Ocp-Apim-Subscription-Region' => $this->region]);
        }

        try {
            $response = $request->post($url, [['Text' => $text]]);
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

        $data = $response->json();
        $translated = is_array($data) ? ($data[0]['translations'][0]['text'] ?? null) : null;
        if (!is_string($translated) || trim($translated) === '') {
            throw new TranslationProviderException('Translation provider returned an empty result.');
        }

        return trim($translated);
    }
}
