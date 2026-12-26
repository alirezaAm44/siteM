<!DOCTYPE html>
<html lang="{{ $locale ?? 'fa' }}" dir="{{ ($isRtl ?? true) ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ __('site.page_not_found') }} — {{ __('site.site_name') }}</title>
    <style>body{font-family:"Vazirmatn","Segoe UI",Tahoma,sans-serif;background:#f7faf7;color:#14301f;margin:0;display:grid;place-items:center;min-height:100vh}.card{background:#fff;border:1px solid #dce5dd;border-radius:20px;padding:48px 32px;text-align:center;max-width:520px;margin:16px}.code{font-size:4rem;font-weight:900;color:#0a5c36;margin:0}a{display:inline-block;margin-top:16px;background:#dc1f36;color:#fff;text-decoration:none;padding:12px 26px;border-radius:999px;font-weight:700}</style>
</head>
<body><div class="card"><p class="code">404</p><h1>{{ __('site.page_not_found') }}</h1><p>{{ __('site.page_not_found_text') }}</p><a href="/{{ $locale ?? 'fa' }}">{{ __('site.back_home') }}</a></div></body>
</html>
