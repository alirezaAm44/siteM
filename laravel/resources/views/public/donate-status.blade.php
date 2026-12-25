@extends('layouts.public')
@section('title', __('site.donation_pending_title'))
@section('content')
<section class="container" style="padding-block:48px">
    <div class="article-wrap status-hero">
        @if($donation->status === 'successful')
            <div class="status-icon" aria-hidden="true">✅</div>
            <h1>{{ __('site.donation_success_title') }}</h1>
            <p>{{ __('site.donation_success_text') }}</p>
        @else
            <div class="status-icon" aria-hidden="true">⏳</div>
            <h1>{{ __('site.donation_pending_title') }}</h1>
            <p>{{ __('site.donation_pending_text') }}</p>
            @unless($gatewayConfigured)
                <p class="alert-error" style="text-align:start">{{ __('site.gateway_not_configured_note') }}</p>
            @endunless
        @endif
        <p class="small">
            {{ __('site.reference_code') }}: <strong dir="ltr">{{ $donation->reference_code }}</strong><br>
            {{ __('site.donate_box_title') }}: {{ $donation->campaign?->loc('title', $locale) }}<br>
            {{ \App\Support\Money::format((int) $donation->amount_minor, $locale, $donation->currency) }}
        </p>
        <p style="margin-block-start:20px">
            <a class="btn-donate" href="/{{ $locale }}">{{ __('site.back_home') }}</a>
        </p>
    </div>
</section>
@endsection
