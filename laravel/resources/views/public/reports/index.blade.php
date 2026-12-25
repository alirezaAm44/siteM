@extends('layouts.public')
@section('title', __('site.reports_title'))
@section('content')
<section class="container" style="padding-block:32px 48px">
    <h1>{{ __('site.reports_title') }}</h1>
    @if($reports->isEmpty())
        <p class="empty-note">{{ __('site.no_results') }}</p>
    @else
        <div class="news-grid" style="margin-block-start:20px">
            @foreach($reports as $report)
                <article class="campaign-card">
                    <div class="card-body">
                        <div class="card-location">
                            {{ \App\Support\Jalali::format($report->period_start, $locale) }} — {{ \App\Support\Jalali::format($report->period_end, $locale) }}
                        </div>
                        <h3 class="card-title">
                            <a href="/{{ $locale }}/reports/{{ $report->slug }}">{{ $report->loc('title', $locale) }}</a>
                        </h3>
                        @if($report->campaign)
                            <p class="card-summary">{{ $report->campaign->loc('title', $locale) }}</p>
                        @else
                            <p class="card-summary">{{ __('site.organization_report') }}</p>
                        @endif
                        <a class="btn-card-red" href="/{{ $locale }}/reports/{{ $report->slug }}">{{ __('site.read_more') }} <span class="btn-chevron" aria-hidden="true">‹</span></a>
                    </div>
                </article>
            @endforeach
        </div>
        {{ $reports->links() }}
    @endif
</section>
@endsection
