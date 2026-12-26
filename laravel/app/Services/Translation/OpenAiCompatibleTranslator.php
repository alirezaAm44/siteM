<?php
namespace App\Services\Translation;

use App\Contracts\Translator;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * OpenAI-compatible chat-completions translator (works with OpenAI or any
 * compatible endpoint via AI_TRANSLATION_BASE_URL / AI_TRANSLATION_MODEL).
 */
class OpenAiCompatibleTranslator implements Translator
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $baseUrl,
        private readonly string $model,
    ) {
    }

    public function name(): string
    {
        return 'openai-compatible:'.$this->model;
    }

    public function translate(string $text, string $sourceLocale, string $targetLocale): string
    {
        if (trim($text) === '') {
            return $text;
        }
        if ($this->apiKey === '') {
            throw new TranslationNotConfiguredException('AI_TRANSLATION_API_KEY is empty.');
        }
        $languageNames = ['fa' => 'Persian', 'ar' => 'Arabic', 'en' => 'English'];
        $sourceName = $languageNames[$sourceLocale] ?? $sourceLocale;
        $targetName = $languageNames[$targetLocale] ?? $targetLocale;

        try {
            $response = Http::withToken($this->apiKey)
                ->timeout(45)
                ->post(rtrim($this->baseUrl, '/').'/chat/completions', [
                    'model' => $this->model,
                    'temperature' => 0.2,
                    'messages' => [
                        [
                            'role' => 'system',
                            'content' => 'You are a professional translator for a charity website. '
                                .'Translate the user text from '.$sourceName.' to '.$targetName.'. '
                                .'Preserve any HTML tags exactly as they are. '
                                .'Output ONLY the translation, with no explanations.',
                        ],
                        ['role' => 'user', 'content' => $text],
                    ],
                ]);
        } catch (Throwable $e) {
            throw new TranslationProviderException('Translation provider unreachable: '.$e->getMessage(), 0, $e);
        }

        if (!$response->successful()) {
            throw new TranslationProviderException(
                'Translation provider returned HTTP '.$response->status().'.'
            );
        }
        $content = $response->json('choices.0.message.content');
        if (!is_string($content) || trim($content) === '') {
            throw new TranslationProviderException('Translation provider returned an empty result.');
        }
        return trim($content);
    }
}
