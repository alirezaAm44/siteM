<!DOCTYPE html>
<html lang="{{ $locale }}" dir="{{ $isRtl ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', __('site.site_name'))</title>
    <meta name="description" content="@yield('meta_description', __('site.tagline'))">
    <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230a5c36'/%3E%3Cpath d='M16 8l6 12h-4.2L16 16.6 14.2 20H10z' fill='%23fff'/%3E%3C/svg%3E">
    <link rel="stylesheet" href="{{ asset('assets/css/site.css') }}?v=1">
    @stack('styles')
</head>
<body>
@php
    $settings = app(\App\Services\SettingsService::class);
    $siteName = $settings->localized('siteName', $locale) ?: __('site.site_name');
    $tagline = $settings->localized('tagline', $locale);
    $contactEmail = $settings->localized('contactEmail', $locale);
    $contactPhone = $settings->localized('contactPhone', $locale);
    // Locale-switch target preserving the sub-path + query string.
    $segments = array_values(array_filter(explode('/', trim(request()->path(), '/')), fn ($s) => $s !== ''));
    if (!empty($segments) && in_array($segments[0], ['fa', 'ar', 'en'], true)) {
        array_shift($segments);
    }
    $restPath = implode('/', $segments);
    $queryString = request()->getQueryString() ? '?'.request()->getQueryString() : '';
    $localeUrl = fn ($target) => '/'.$target.($restPath ? '/'.$restPath : '').$queryString;
    $navActive = function (string $name) {
        return request()->routeIs($name) || request()->routeIs($name.'.*');
    };
@endphp

<header class="site-header">
    <div class="top-bar">
        <div class="container top-bar-inner">
            <div class="top-bar-right">
                @if($contactPhone)<span dir="ltr">{{ $contactPhone }}</span>@endif
                @if($contactEmail)<a href="mailto:{{ $contactEmail }}">{{ $contactEmail }}</a>@endif
            </div>
            <nav class="lang-switcher" aria-label="Language">
                @foreach(['fa' => 'فارسی', 'ar' => 'العربية', 'en' => 'English'] as $code => $label)
                    <a href="{{ $localeUrl($code) }}" class="{{ $locale === $code ? 'lang-active active' : '' }}" hreflang="{{ $code }}">{{ $label }}</a>
                @endforeach
            </nav>
        </div>
    </div>

    <div class="container header-inner">
        <a class="brand" href="/{{ $locale }}">
            <span class="brand-logo" aria-hidden="true">
                <svg viewBox="0 0 48 48" width="44" height="44" role="img" aria-label="{{ $siteName }}">
                    <rect width="48" height="48" rx="11" fill="#0a5c36"/>
                    <path d="M24 10l9 18h-6.3L24 22l-2.7 6H15z" fill="#fff"/>
                    <path d="M13 33c3.5-2.4 7-3.6 11-3.6s7.5 1.2 11 3.6c-3.5 2.3-7 3.4-11 3.4s-7.5-1.1-11-3.4z" fill="#22a853"/>
                </svg>
            </span>
            <span class="brand-text">
                <span class="brand-name">{{ $siteName }}</span>
                @if($tagline)<span class="brand-tagline">{{ $tagline }}</span>@endif
            </span>
        </a>

        <nav class="desktop-nav" aria-label="Main">
            <a href="/{{ $locale }}" class="{{ $navActive('public.home') ? 'nav-active' : '' }}">{{ __('site.nav_home') }}</a>
            <a href="/{{ $locale }}/campaigns" class="{{ $navActive('public.campaigns.index') ? 'nav-active' : '' }}">{{ __('site.nav_campaigns') }}</a>
            <a href="/{{ $locale }}/news" class="{{ $navActive('public.news.index') ? 'nav-active' : '' }}">{{ __('site.nav_news') }}</a>
            <a href="/{{ $locale }}/reports" class="{{ $navActive('public.reports.index') ? 'nav-active' : '' }}">{{ __('site.nav_reports') }}</a>
            <a href="/{{ $locale }}/pages/about" class="{{ $navActive('public.pages.show') ? 'nav-active' : '' }}">{{ __('site.nav_about') }}</a>
            <a href="/{{ $locale }}/contact" class="{{ $navActive('public.contact') ? 'nav-active' : '' }}">{{ __('site.nav_contact') }}</a>
        </nav>

        <div class="header-actions">
            <a class="icon-btn" href="/{{ $locale }}/search" aria-label="{{ __('site.search_button') }}">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
            </a>
            <a class="btn-donate" href="/{{ $locale }}/campaigns">{{ __('site.donate_now') }}</a>
            <button class="mobile-menu-btn" type="button" data-drawer-open aria-label="{{ __('site.menu') }}">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            </button>
        </div>
    </div>

    <div class="mobile-drawer-backdrop" data-drawer-close hidden></div>
    <aside class="mobile-drawer" aria-label="{{ __('site.menu') }}" hidden>
        <button class="mobile-drawer-close" type="button" data-drawer-close aria-label="{{ __('site.close') }}">✕</button>
        <nav>
            <a href="/{{ $locale }}" class="mobile-drawer-link">{{ __('site.nav_home') }}</a>
            <a href="/{{ $locale }}/campaigns" class="mobile-drawer-link">{{ __('site.nav_campaigns') }}</a>
            <a href="/{{ $locale }}/news" class="mobile-drawer-link">{{ __('site.nav_news') }}</a>
            <a href="/{{ $locale }}/reports" class="mobile-drawer-link">{{ __('site.nav_reports') }}</a>
            <a href="/{{ $locale }}/pages/about" class="mobile-drawer-link">{{ __('site.nav_about') }}</a>
            <a href="/{{ $locale }}/contact" class="mobile-drawer-link">{{ __('site.nav_contact') }}</a>
        </nav>
        <div class="mobile-drawer-langs">
            <nav class="lang-switcher" aria-label="Language">
                @foreach(['fa' => 'فارسی', 'ar' => 'العربية', 'en' => 'English'] as $code => $label)
                    <a href="{{ $localeUrl($code) }}" class="{{ $locale === $code ? 'lang-active active' : '' }}">{{ $label }}</a>
                @endforeach
            </nav>
        </div>
    </aside>
</header>

<main>
    @yield('content')
</main>

<footer class="site-footer">
    <svg class="footer-wave" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,32 C240,58 480,6 720,30 C960,54 1200,10 1440,34 L1440,60 L0,60 Z" fill="#053b21"/>
    </svg>
    <div class="footer-inner">
        <div class="container">
            <div class="footer-top">
                <div class="footer-brand">
                    <div class="brand-name">{{ $siteName }}</div>
                    <p class="footer-slogan">{{ $tagline }}</p>
                </div>
                <nav class="footer-links" aria-label="{{ __('site.footer_quick_links') }}">
                    <h3>{{ __('site.footer_quick_links') }}</h3>
                    <a href="/{{ $locale }}/campaigns">{{ __('site.nav_campaigns') }}</a>
                    <a href="/{{ $locale }}/news">{{ __('site.nav_news') }}</a>
                    <a href="/{{ $locale }}/reports">{{ __('site.nav_reports') }}</a>
                    <a href="/{{ $locale }}/pages/about">{{ __('site.nav_about') }}</a>
                    <a href="/{{ $locale }}/contact">{{ __('site.nav_contact') }}</a>
                </nav>
                <div class="footer-contact">
                    <h3>{{ __('site.footer_contact') }}</h3>
                    @php $address = $settings->localized('address', $locale); @endphp
                    @if($address)<p>{{ $address }}</p>@endif
                    @if($contactPhone)<p dir="ltr">{{ $contactPhone }}</p>@endif
                    @if($contactEmail)<p><a href="mailto:{{ $contactEmail }}">{{ $contactEmail }}</a></p>@endif
                    @php $socials = $settings->get('socialLinks'); @endphp
                    @if(is_array($socials) && $socials !== [])
                        <div class="footer-socials">
                            @foreach($socials as $network => $url)
                                @if(is_string($url) && $url !== '')
                                    <a href="{{ $url }}" target="_blank" rel="noopener noreferrer nofollow">{{ ucfirst((string) $network) }}</a>
                                @endif
                            @endforeach
                        </div>
                    @endif
                </div>
            </div>
            <div class="footer-bottom">
                <span class="security-badge">SSL&nbsp;•&nbsp;{{ __('site.site_name') }}</span>
                <p class="footer-copy">
                    © {{ $locale === 'en' ? now()->format('Y') : substr(\App\Support\Jalali::toJalaliString(now()), 0, 4) }} {{ $siteName }} — {{ __('site.rights_reserved') }}
                    <span class="footer-heart" aria-hidden="true">❤</span>
                </p>
            </div>
        </div>
    </div>
</footer>

<script src="{{ asset('assets/js/site.js') }}?v=1" defer></script>
@stack('scripts')
</body>
</html>
