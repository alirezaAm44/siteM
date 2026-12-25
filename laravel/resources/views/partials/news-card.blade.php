<article class="campaign-card news-card">
    <a class="card-img-wrap" href="/{{ $locale }}/news/{{ $post->slug }}">
        @if($post->coverMedia?->publicUrl())
            <img class="card-img" src="{{ $post->coverMedia->publicUrl() }}" alt="{{ $post->loc('title', $locale) }}" loading="lazy">
        @else
            <span class="card-img card-media-placeholder" aria-hidden="true"></span>
        @endif
    </a>
    <div class="card-body">
        @if($post->published_at)
            <div class="card-location">{{ \App\Support\Jalali::format($post->published_at, $locale) }}</div>
        @endif
        <h3 class="card-title">
            <a href="/{{ $locale }}/news/{{ $post->slug }}">{{ $post->loc('title', $locale) }}</a>
        </h3>
        @if($post->loc('excerpt', $locale))
            <p class="card-summary">{{ $post->loc('excerpt', $locale) }}</p>
        @endif
        <a class="btn-card-red" href="/{{ $locale }}/news/{{ $post->slug }}">
            {{ __('site.read_more') }} <span class="btn-chevron" aria-hidden="true">‹</span>
        </a>
    </div>
</article>
