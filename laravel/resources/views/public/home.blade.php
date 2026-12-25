@extends('layouts.public')

@section('title', __('site.site_name').' — '.__('site.tagline'))

@section('content')
<section class="hero" data-hero>
    @forelse($slider as $index => $item)
        <div class="hero-slide {{ $index === 0 ? 'active' : '' }}" data-slide>
            @if($item->media?->publicUrl())
                <img class="hero-img" src="{{ $item->media->publicUrl() }}" alt="{{ $item->captionFor($locale) }}" loading="{{ $index === 0 ? 'eager' : 'lazy' }}">
            @else
                <div class="hero-img hero-placeholder" aria-hidden="true"></div>
            @endif
            <div class="hero-shade" aria-hidden="true"></div>
            <div class="hero-content">
                <h1>{{ $item->captionFor($locale) ?: $heroSlogan }}</h1>
                <div class="hero-actions">
                    <a class="btn-donate" href="/{{ $locale }}/campaigns">{{ __('site.donate_now') }}</a>
                    @if($item->link_url)
                        <a class="btn-hero-outline" href="{{ $item->link_url }}">{{ __('site.read_more') }} <span class="btn-chevron" aria-hidden="true">‹</span></a>
                    @endif
                </div>
            </div>
        </div>
    @empty
        <div class="hero-slide active" data-slide>
            <div class="hero-img hero-placeholder" aria-hidden="true"></div>
            <div class="hero-shade" aria-hidden="true"></div>
            <div class="hero-content">
                <h1>{{ $heroSlogan }}</h1>
                <div class="hero-actions">
                    <a class="btn-donate" href="/{{ $locale }}/campaigns">{{ __('site.donate_now') }}</a>
                    <a class="btn-hero-outline" href="/{{ $locale }}/pages/about">{{ __('site.nav_about') }} <span class="btn-chevron" aria-hidden="true">‹</span></a>
                </div>
            </div>
        </div>
    @endforelse

    @if($slider->count() > 1)
        <button class="hero-arrow hero-prev" type="button" data-hero-prev aria-label="‹">‹</button>
        <button class="hero-arrow hero-next" type="button" data-hero-next aria-label="›">›</button>
        <div class="slider-dots" aria-hidden="true">
            @foreach($slider as $index => $item)
                <button type="button" class="dot {{ $index === 0 ? 'dot-active' : '' }}" data-hero-dot="{{ $index }}"></button>
            @endforeach
        </div>
    @endif
</section>

@if($news->isNotEmpty())
<div class="ticker" aria-label="{{ __('site.latest_updates') }}">
    <span class="ticker-badge">{{ __('site.latest_updates') }}</span>
    <div class="ticker-viewport">
        <div class="ticker-track">
            @foreach($news as $post)
                <a class="ticker-link" href="/{{ $locale }}/news/{{ $post->slug }}">{{ $post->loc('title', $locale) }}</a>
            @endforeach
            @foreach($news as $post)
                <a class="ticker-link" href="/{{ $locale }}/news/{{ $post->slug }}" aria-hidden="true">{{ $post->loc('title', $locale) }}</a>
            @endforeach
        </div>
    </div>
</div>
@endif

<section class="container" style="margin-block-start:32px">
    <div class="stat-band">
        <div class="stat-card">
            <div class="stat-num">{{ $stats['campaigns'] }}</div>
            <div>{{ __('site.stats_campaigns') }}</div>
        </div>
        <div class="stat-card">
            <div class="stat-num">{{ \App\Support\Money::compact($stats['donations_minor'], $locale) }}</div>
            <div>{{ __('site.stats_donations_amount') }}</div>
        </div>
        <div class="stat-card">
            <div class="stat-num">{{ $stats['donations_count'] }}</div>
            <div>{{ __('site.stats_donations_count') }}</div>
        </div>
        <div class="stat-card">
            <div class="stat-num">{{ $stats['reports'] }}</div>
            <div>{{ __('site.stats_reports') }}</div>
        </div>
    </div>
</section>

@if($featured->isNotEmpty())
<section class="container" style="margin-block-end:40px">
    <div class="section-head">
        <h2>{{ __('site.featured_campaigns') }}</h2>
        <a href="/{{ $locale }}/campaigns">{{ __('site.view_all') }} ←</a>
    </div>
    <div class="campaigns-wrapper">
        <div class="campaigns-grid">
            @foreach($featured as $campaign)
                @include('partials.campaign-card', ['campaign' => $campaign])
            @endforeach
        </div>
    </div>
</section>
@endif

@if($latest->isNotEmpty())
<section class="container" style="margin-block-end:40px">
    <div class="section-head">
        <h2>{{ __('site.latest_campaigns') }}</h2>
        <a href="/{{ $locale }}/campaigns">{{ __('site.view_all') }} ←</a>
    </div>
    <div class="news-grid">
        @foreach($latest as $campaign)
            @include('partials.campaign-card', ['campaign' => $campaign])
        @endforeach
    </div>
</section>
@endif

@if($news->isNotEmpty())
<section class="container" style="margin-block-end:48px">
    <div class="section-head">
        <h2>{{ __('site.latest_news') }}</h2>
        <a href="/{{ $locale }}/news">{{ __('site.view_all') }} ←</a>
    </div>
    <div class="news-grid">
        @foreach($news as $post)
            @include('partials.news-card', ['post' => $post])
        @endforeach
    </div>
</section>
@endif
@endsection
