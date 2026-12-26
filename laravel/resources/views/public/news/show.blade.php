@extends('layouts.public')
@section('title', $post->loc('title', $locale))
@section('meta_description', $post->loc('excerpt', $locale))
@section('content')
<section class="container" style="padding-block:24px 48px">
    <a class="back-link" href="/{{ $locale }}/news">← {{ __('site.nav_news') }}</a>
    <article class="article-wrap">
        @if($post->coverMedia?->publicUrl())
            <img src="{{ $post->coverMedia->publicUrl() }}" alt="{{ $post->loc('title', $locale) }}" style="inline-size:100%;border-radius:20px;margin-block:16px">
        @endif
        <h1>{{ $post->loc('title', $locale) }}</h1>
        @if($post->published_at)
            <p class="small">{{ \App\Support\Jalali::format($post->published_at, $locale) }}</p>
        @endif
        @if($post->loc('excerpt', $locale))
            <p class="lead">{{ $post->loc('excerpt', $locale) }}</p>
        @endif
        <div class="rich-content">{!! $post->loc('body', $locale) !!}</div>
    </article>
    @if($related->isNotEmpty())
        <section style="margin-block-start:40px">
            <h2>{{ __('site.latest_news') }}</h2>
            <div class="news-grid">
                @foreach($related as $relatedPost)
                    @include('partials.news-card', ['post' => $relatedPost])
                @endforeach
            </div>
        </section>
    @endif
</section>
@endsection
