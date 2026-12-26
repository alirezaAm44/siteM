@extends('layouts.public')
@section('title', $page->loc('title', $locale))
@section('content')
<section class="container" style="padding-block:32px 48px">
    <article class="article-wrap">
        <h1>{{ $page->loc('title', $locale) }}</h1>
        <div class="rich-content">{!! $page->loc('body', $locale) !!}</div>
    </article>
</section>
@endsection
