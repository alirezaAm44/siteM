<article class="campaign-card">
    <a class="card-img-wrap" href="/{{ $locale }}/campaigns/{{ $campaign->slug }}">
        @if($campaign->coverMedia?->publicUrl())
            <img class="card-img" src="{{ $campaign->coverMedia->publicUrl() }}" alt="{{ $campaign->loc('title', $locale) }}" loading="lazy">
        @else
            <span class="card-img card-media-placeholder" aria-hidden="true"></span>
        @endif
        <span class="card-badge">{{ __('site.active_badge') }}</span>
    </a>
    <div class="card-body">
        @if($campaign->category)
            <div class="card-location">{{ $campaign->category->nameFor($locale) }}</div>
        @endif
        <h3 class="card-title">
            <a href="/{{ $locale }}/campaigns/{{ $campaign->slug }}">{{ $campaign->loc('title', $locale) }}</a>
        </h3>
        @if($campaign->loc('short_description', $locale))
            <p class="card-summary">{{ $campaign->loc('short_description', $locale) }}</p>
        @endif
        <div class="progress-bar" role="progressbar" aria-valuenow="{{ round($campaign->progressPercent()) }}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill" style="width: {{ $campaign->progressPercent() }}%"></div>
        </div>
        <div class="progress-meta">
            <span>{{ __('site.raised') }}: <strong>{{ \App\Support\Money::format($campaign->confirmedMinor(), $locale, $campaign->currency) }}</strong></span>
            @if($campaign->goal_amount_minor)
                <span class="progress-end">{{ __('site.goal') }}: {{ \App\Support\Money::format((int) $campaign->goal_amount_minor, $locale, $campaign->currency) }}</span>
            @endif
        </div>
        <a class="btn-card-red" href="/{{ $locale }}/campaigns/{{ $campaign->slug }}#donate">
            {{ __('site.donate_now') }} <span class="btn-chevron" aria-hidden="true">‹</span>
        </a>
    </div>
</article>
