@extends('layouts.public')
@section('title', $report->loc('title', $locale))
@section('content')
<section class="container" style="padding-block:24px 48px">
    <a class="back-link" href="/{{ $locale }}/reports">← {{ __('site.nav_reports') }}</a>
    <article class="article-wrap">
        <h1>{{ $report->loc('title', $locale) }}</h1>
        <p class="small">
            {{ __('site.report_period') }}:
            {{ \App\Support\Jalali::format($report->period_start, $locale) }} — {{ \App\Support\Jalali::format($report->period_end, $locale) }}
            @if($report->published_at)
                · {{ __('site.published_at') }}: {{ \App\Support\Jalali::format($report->published_at, $locale) }}
            @endif
        </p>
        @if($report->loc('summary', $locale))
            <div class="rich-content">{!! $report->loc('summary', $locale) !!}</div>
        @endif
        @php $totals = $report->totals ?? []; @endphp
        <div class="table-wrap" style="margin-block-start:24px">
            <table class="data-table">
                <tbody>
                    <tr><th scope="row">{{ __('site.donations_count') }}</th><td>{{ $totals['donations_count'] ?? '—' }}</td></tr>
                    <tr><th scope="row">{{ __('site.total_donations') }}</th><td>{{ isset($totals['donations_minor']) ? \App\Support\Money::format((int) $totals['donations_minor'], $locale, $totals['currency'] ?? 'IRR') : '—' }}</td></tr>
                    <tr><th scope="row">{{ __('site.total_expenses') }}</th><td>{{ isset($totals['expenses_minor']) ? \App\Support\Money::format((int) $totals['expenses_minor'], $locale, $totals['currency'] ?? 'IRR') : '—' }}</td></tr>
                    <tr><th scope="row">{{ __('site.adjustments') }}</th><td>{{ isset($totals['adjustments_minor']) ? \App\Support\Money::format((int) $totals['adjustments_minor'], $locale, $totals['currency'] ?? 'IRR') : '—' }}</td></tr>
                    <tr><th scope="row">{{ __('site.balance') }}</th><td><strong>{{ isset($totals['balance_minor']) ? \App\Support\Money::format((int) $totals['balance_minor'], $locale, $totals['currency'] ?? 'IRR') : '—' }}</strong></td></tr>
                </tbody>
            </table>
        </div>
    </article>
</section>
@endsection
