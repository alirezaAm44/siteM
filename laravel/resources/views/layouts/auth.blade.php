<!DOCTYPE html>
<html lang="{{ $locale ?? 'fa' }}" dir="{{ ($isRtl ?? true) ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title') — {{ __('admin.panel_title') }}</title>
    <link rel="stylesheet" href="{{ asset('assets/css/admin.css') }}?v=1">
</head>
<body class="auth-body">
    <main class="auth-card">
        <div class="auth-brand">{{ __('site.site_name') }}</div>
        @if(session('status'))
            <div class="alert-success">{{ session('status') }}</div>
        @endif
        @yield('content')
    </main>
</body>
</html>
