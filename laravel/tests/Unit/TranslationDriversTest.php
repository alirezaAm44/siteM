<?php
namespace Tests\Unit;

use App\Services\Translation\AzureTranslator;
use App\Services\Translation\GoogleTranslateTranslator;
use App\Services\Translation\LibreTranslateTranslator;
use App\Services\Translation\TranslationNotConfiguredException;
use App\Services\Translation\TranslationProviderException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TranslationDriversTest extends TestCase
{
    public function test_google_parses_and_decodes_response(): void
    {
        Http::fake([
            'translation.googleapis.com/*' => Http::response([
                'data' => ['translations' => [['translatedText' => 'Hello &amp; welcome']]],
            ]),
        ]);

        $translator = new GoogleTranslateTranslator('test-key');
        $this->assertSame('google-cloud-translation', $translator->name());
        $this->assertSame('Hello & welcome', $translator->translate('سلام و خوش آمدید', 'fa', 'en'));
    }

    public function test_google_without_key_fails_loudly(): void
    {
        $this->expectException(TranslationNotConfiguredException::class);
        (new GoogleTranslateTranslator(''))->translate('متن', 'fa', 'en');
    }

    public function test_azure_parses_response_and_sends_key_header(): void
    {
        Http::fake([
            'api.cognitive.microsofttranslator.com/*' => Http::response([
                [['translations' => [['text' => 'Welcome', 'to' => 'en']]]],
            ]),
        ]);

        $translator = new AzureTranslator('azure-key', 'swedencentral');
        $this->assertSame('Welcome', $translator->translate('خوش آمدید', 'fa', 'en'));

        Http::assertSent(function (Request $request) {
            return $request->header('Ocp-Apim-Subscription-Key')[0] === 'azure-key'
                && str_contains($request->url(), 'from=fa')
                && str_contains($request->url(), 'to=en');
        });
    }

    public function test_libretranslate_parses_response_and_sends_api_key(): void
    {
        Http::fake([
            'translate.example.test/*' => Http::response(['translatedText' => 'مرحبا بالعالم']),
        ]);

        $translator = new LibreTranslateTranslator('https://translate.example.test', 'libre-key');
        $this->assertSame('libretranslate-self-hosted', $translator->name());
        $this->assertSame('مرحبا بالعالم', $translator->translate('سلام دنیا', 'fa', 'ar'));

        Http::assertSent(function (Request $request) {
            return ($request['api_key'] ?? null) === 'libre-key'
                && ($request['source'] ?? null) === 'fa'
                && ($request['target'] ?? null) === 'ar';
        });
    }

    public function test_provider_http_error_becomes_provider_exception(): void
    {
        Http::fake([
            'translation.googleapis.com/*' => Http::response([
                'error' => ['message' => 'Daily Limit Exceeded'],
            ], 403),
        ]);

        try {
            (new GoogleTranslateTranslator('k'))->translate('متن', 'fa', 'en');
            $this->fail('Expected TranslationProviderException.');
        } catch (TranslationProviderException $e) {
            $this->assertStringContainsString('403', $e->getMessage());
            $this->assertStringContainsString('Daily Limit Exceeded', $e->getMessage());
        }
    }

    public function test_empty_text_short_circuits_without_http(): void
    {
        Http::fake();
        $translator = new LibreTranslateTranslator('https://translate.example.test');
        $this->assertSame('  ', $translator->translate('  ', 'fa', 'en'));
        Http::assertNothingSent();
    }
}
