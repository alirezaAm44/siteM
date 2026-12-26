<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SetLocale
{
    public const SUPPORTED = ['fa', 'ar', 'en'];
    public const RTL_LOCALES = ['fa', 'ar'];

    public function handle(Request $request, Closure $next): Response
    {
        $locale = $request->route('locale');
        if (!in_array($locale, self::SUPPORTED, true)) {
            $locale = $request->user()?->locale
                ?? $request->session()->get('locale', 'fa');
            if (!in_array($locale, self::SUPPORTED, true)) {
                $locale = 'fa';
            }
        }
        app()->setLocale($locale);
        $request->session()->put('locale', $locale);
        view()->share('locale', $locale);
        view()->share('isRtl', in_array($locale, self::RTL_LOCALES, true));
        view()->share('supportedLocales', self::SUPPORTED);

        return $next($request);
    }
}
