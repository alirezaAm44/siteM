@extends('layouts.public')
@section('title', __('site.search_results'))
@section('content')
<section class="container" style="padding-block:32px 48px">
    <h1>{{ __('site.search_results') }}</h1>
    <form method="GET" action="/{{ $locale }}/search" class="search-form" style="margin-block:20px">
        <input type="search" name="q" value="{{ $query }}" placeholder="{{ __('site.search_placeholder') }}" aria-label="{{ __('site.search_button') }}">
        <button class="btn-donate" type="submit" style="border:0;cursor:pointer">{{ __('site.search_button') }}</button>
    </form>

    @if($query === '')
        <p class="empty-note">{{ __('site.search_placeholder') }}</p>
    @else
        <p>{{ __('site.results_for') }}: <strong>{{ $query }}</strong></p>

        @if($campaigns->isNotEmpty())
            <h2 style="margin-block-start:28px">{{ __('site.in_campaigns') }}</h2>
            <div class="news-grid">
                @foreach($campaigns as $campaign)
                    @include('partials.campaign-card', ['campaign' => $campaign])
                @endforeach
            </div>
        @endif

        @if($news->isNotEmpty())
            <h2 style="margin-block-start:28px">{{ __('site.in_news') }}</h2>
            <div class="news-grid">
                @foreach($news as $post)
                    @include('partials.news-card', ['post' => $post])
                @endforeach
            </div>
        @endif

        @if($pages->isNotEmpty())
            <h2 style="margin-block-start:28px">{{ __('site.in_pages') }}</h2>
            <ul>
                @foreach($pages as $page)
                    <li><a href="/{{ $locale }}/pages/{{ $page->slug }}">{{ $page->loc('title', $locale) }}</a></li>
                @endforeach
            </ul>
        @endif

        @if($campaigns->isEmpty() && $news->isEmpty() && $pages->isEmpty())
            <p class="empty-note">{{ __('site.no_results') }}</p>
        @endif
    @endif
</section>
@endsection
