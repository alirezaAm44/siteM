<?php
namespace App\Providers;

use App\Contracts\PaymentGateway;
use App\Contracts\Translator;
use App\Services\Payments\HmacPaymentGateway;
use App\Services\Payments\NullPaymentGateway;
use App\Services\Translation\NullTranslator;
use App\Services\Translation\AzureTranslator;
use App\Services\Translation\GoogleTranslateTranslator;
use App\Services\Translation\LibreTranslateTranslator;
use App\Services\Translation\OpenAiCompatibleTranslator;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PaymentGateway::class, function () {
            $driver = (string) config('services.payment.driver', 'null');
            if ($driver === 'hmac') {
                return new HmacPaymentGateway(
                    (string) config('services.payment.base_url', ''),
                    (string) config('services.payment.merchant_id', ''),
                    (string) config('services.payment.secret', ''),
                );
            }
            return new NullPaymentGateway();
        });

        $this->app->singleton(Translator::class, function () {
            $driver = (string) config('services.ai_translation.driver', 'null');
            if ($driver === 'openai') {
                return new OpenAiCompatibleTranslator(
                    (string) config('services.ai_translation.api_key', ''),
                    (string) config('services.ai_translation.base_url', 'https://api.openai.com/v1'),
                    (string) config('services.ai_translation.model', 'gpt-4o-mini'),
                );
            }
            if ($driver === 'google') {
                return new GoogleTranslateTranslator(
                    (string) config('services.ai_translation.google_api_key', '')
                );
            }
            if ($driver === 'azure') {
                return new AzureTranslator(
                    (string) config('services.ai_translation.azure_api_key', ''),
                    (string) config('services.ai_translation.azure_region', '')
                );
            }
            if ($driver === 'libretranslate') {
                return new LibreTranslateTranslator(
                    (string) config('services.ai_translation.libre_base_url', 'http://127.0.0.1:5000'),
                    (string) config('services.ai_translation.libre_api_key', '')
                );
            }
            return new NullTranslator();
        });
    }

    public function boot(): void
    {
        // Login throttle: lock an account after repeated failures from the
        // same IP (mirrors the original throttle.ts: 5 failures / 15 min).
        RateLimiter::for('login', function (Request $request) {
            $email = strtolower((string) $request->input('email', ''));
            return Limit::perMinutes(15, 5)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(60)->by($request->ip());
        });

        // Public form throttles (donate/contact): per-IP ceilings.
        RateLimiter::for('public-forms', function (Request $request) {
            return Limit::perMinutes(10, 10)->by('public-forms|'.$request->ip());
        });
    }
}
