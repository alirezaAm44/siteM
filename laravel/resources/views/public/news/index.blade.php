@extends('layouts.public')
@section('title', __('site.news_title'))
@section('content')
<section class="container" style="padding-block:32px 48px">
    <h1>{{ __('site.news_title') }}</h1>
    @if($posts->isEmpty())
        <p class="empty-note">{{ __('site.no_results') }}</p>
    @else
        <div class="news-grid" style="margin-block-start:20px">
            @foreach($posts as $post)
                @include('partials.news-card', ['post' => $post])
            @endforeach
        </div>
        {{ $posts->links() }}
    @endif
</section>
@endsection
