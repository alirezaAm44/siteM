@extends('layouts.public')

@section('title', __('site.campaigns_title'))

@section('content')
<section class="container" style="padding-block:32px 48px">
    <h1>{{ __('site.campaigns_title') }}</h1>

    <form method="GET" action="/{{ $locale }}/campaigns" class="filter-bar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-block:20px">
        <div class="field" style="margin:0;flex:1 1 240px">
            <label for="q">{{ __('site.search_button') }}</label>
            <input id="q" type="search" name="q" value="{{ $search }}" placeholder="{{ __('site.search_placeholder') }}">
        </div>
        <div class="field" style="margin:0">
            <label for="category">{{ __('site.all_categories') }}</label>
            <select id="category" name="category">
                <option value="">{{ __('site.all_categories') }}</option>
                @foreach($categories as $category)
                    <option value="{{ $category->slug }}" {{ $currentCategory === $category->slug ? 'selected' : '' }}>{{ $category->nameFor($locale) }}</option>
                @endforeach
            </select>
        </div>
        <div class="field" style="margin:0">
            <label for="sort">{{ __('site.sort_newest') }}</label>
            <select id="sort" name="sort">
                <option value="newest" {{ $sort === 'newest' ? 'selected' : '' }}>{{ __('site.sort_newest') }}</option>
                <option value="goal" {{ $sort === 'goal' ? 'selected' : '' }}>{{ __('site.sort_goal') }}</option>
                <option value="progress" {{ $sort === 'progress' ? 'selected' : '' }}>{{ __('site.sort_progress') }}</option>
            </select>
        </div>
        <button class="btn-donate" type="submit" style="border:0;cursor:pointer">{{ __('site.search_button') }}</button>
    </form>

    @if($campaigns->isEmpty())
        <p class="empty-note">{{ __('site.no_results') }}</p>
    @else
        <div class="news-grid">
            @foreach($campaigns as $campaign)
                @include('partials.campaign-card', ['campaign' => $campaign])
            @endforeach
        </div>
        {{ $campaigns->links() }}
    @endif
</section>
@endsection
