<?php
namespace App\Contracts;

interface Translator
{
    public function name(): string;

    /**
     * @throws \App\Services\Translation\TranslationNotConfiguredException
     * @throws \App\Services\Translation\TranslationProviderException
     */
    public function translate(string $text, string $sourceLocale, string $targetLocale): string;
}
