<!DOCTYPE html>
<html lang="{{ $locale ?? 'fa' }}" dir="{{ ($isRtl ?? true) ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', __('admin.dashboard')) — {{ __('admin.panel_title') }}</title>
    <link rel="stylesheet" href="{{ asset('assets/css/admin.css') }}?v=1">
    @stack('styles')
</head>
<body>
@php $adminUser = auth()->user(); @endphp
<div class="admin-layout">
    <aside class="admin-sidebar">
        <div class="admin-brand">
            <span class="brand-name">{{ __('site.site_name') }}</span>
            <span class="brand-tagline">{{ __('admin.panel_title') }}</span>
        </div>
        <nav class="admin-nav" aria-label="{{ __('admin.panel_title') }}">
            <a href="{{ route('admin.dashboard') }}" class="{{ request()->routeIs('admin.dashboard') ? 'active' : '' }}">{{ __('admin.dashboard') }}</a>
            @if($adminUser?->canDoAnyScope('users', 'read'))
                <a href="{{ route('admin.users.index') }}" class="{{ request()->routeIs('admin.users.*') ? 'active' : '' }}">{{ __('admin.users') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('campaign_categories', 'read'))
                <a href="{{ route('admin.categories.index') }}" class="{{ request()->routeIs('admin.categories.*') ? 'active' : '' }}">{{ __('admin.categories') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('campaign_series', 'read'))
                <a href="{{ route('admin.series.index') }}" class="{{ request()->routeIs('admin.series.*') ? 'active' : '' }}">{{ __('admin.series') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('campaigns', 'read'))
                <a href="{{ route('admin.campaigns.index') }}" class="{{ request()->routeIs('admin.campaigns.*') ? 'active' : '' }}">{{ __('admin.campaigns') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('donations', 'read'))
                <a href="{{ route('admin.donations.index') }}" class="{{ request()->routeIs('admin.donations.*') ? 'active' : '' }}">{{ __('admin.donations') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('expenses', 'read'))
                <a href="{{ route('admin.expenses.index') }}" class="{{ request()->routeIs('admin.expenses.*') ? 'active' : '' }}">{{ __('admin.expenses') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('donations', 'read'))
                <a href="{{ route('admin.adjustments.index') }}" class="{{ request()->routeIs('admin.adjustments.*') ? 'active' : '' }}">{{ __('admin.adjustments') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('media', 'read'))
                <a href="{{ route('admin.media.index') }}" class="{{ request()->routeIs('admin.media.*') ? 'active' : '' }}">{{ __('admin.media') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('news', 'read'))
                <a href="{{ route('admin.news.index') }}" class="{{ request()->routeIs('admin.news.*') ? 'active' : '' }}">{{ __('admin.news') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('pages', 'read'))
                <a href="{{ route('admin.pages.index') }}" class="{{ request()->routeIs('admin.pages.*') ? 'active' : '' }}">{{ __('admin.pages') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('settings', 'read'))
                <a href="{{ route('admin.slider.index') }}" class="{{ request()->routeIs('admin.slider.*') ? 'active' : '' }}">{{ __('admin.slider') }}</a>
                <a href="{{ route('admin.contact.index') }}" class="{{ request()->routeIs('admin.contact.*') ? 'active' : '' }}">{{ __('admin.contact_inbox') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('public_reports', 'read'))
                <a href="{{ route('admin.reports.index') }}" class="{{ request()->routeIs('admin.reports.*') ? 'active' : '' }}">{{ __('admin.reports') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('translations', 'update'))
                <a href="{{ route('admin.translations.index') }}" class="{{ request()->routeIs('admin.translations.*') ? 'active' : '' }}">{{ __('admin.translations') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('audit_logs', 'read'))
                <a href="{{ route('admin.audit.index') }}" class="{{ request()->routeIs('admin.audit.*') ? 'active' : '' }}">{{ __('admin.audit') }}</a>
            @endif
            @if($adminUser?->canDoAnyScope('settings', 'read'))
                <a href="{{ route('admin.settings.index') }}" class="{{ request()->routeIs('admin.settings.*') ? 'active' : '' }}">{{ __('admin.settings') }}</a>
            @endif
            <a href="{{ route('admin.profile') }}" class="{{ request()->routeIs('admin.profile') || request()->routeIs('admin.mfa.setup') ? 'active' : '' }}">{{ __('admin.profile') }}</a>
        </nav>
    </aside>

    <div class="admin-main">
        <header class="admin-topbar">
            <h1>@yield('heading', __('admin.dashboard'))</h1>
            <div class="admin-userbox">
                <span>{{ $adminUser?->display_name }}</span>
                <form method="POST" action="{{ route('admin.logout') }}" class="inline-form">
                    @csrf
                    <button type="submit" class="btn btn-ghost">{{ __('admin.logout') }}</button>
                </form>
            </div>
        </header>

        @if(session('status'))
            <div class="alert-success">{{ session('status') }}</div>
        @endif
        @if($errors->any())
            <div class="errors-box">
                <ul>
                    @foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach
                </ul>
            </div>
        @endif

        <main class="admin-content">
            @yield('content')
        </main>
    </div>
</div>
<script src="{{ asset('assets/js/admin.js') }}?v=1" defer></script>
@stack('scripts')
</body>
</html>
