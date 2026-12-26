@extends('layouts.public')

@section('title', $campaign->loc('title', $locale))
@section('meta_description', $campaign->loc('short_description', $locale))

@section('content')
<section class="container" style="padding-block:24px 48px">
    <a class="back-link" href="/{{ $locale }}/campaigns">← {{ __('site.nav_campaigns') }}</a>

    @if($campaign->coverMedia?->publicUrl())
        <img class="detail-hero-img" src="{{ $campaign->coverMedia->publicUrl() }}" alt="{{ $campaign->loc('title', $locale) }}" style="inline-size:100%;border-radius:20px;margin-block:16px">
    @endif

    <div class="detail-grid">
        <div class="detail-main">
            @if($campaign->category)
                <span class="badge">{{ $campaign->category->nameFor($locale) }}</span>
            @endif
            <h1>{{ $campaign->loc('title', $locale) }}</h1>
            @if($campaign->loc('short_description', $locale))
                <p class="lead">{{ $campaign->loc('short_description', $locale) }}</p>
            @endif

            <div class="amounts" style="display:flex;gap:24px;flex-wrap:wrap;margin-block:16px">
                <div><strong>{{ __('site.raised') }}:</strong> {{ \App\Support\Money::format($campaign->confirmedMinor(), $locale, $campaign->currency) }}</div>
                @if($campaign->goal_amount_minor)
                    <div><strong>{{ __('site.goal') }}:</strong> {{ \App\Support\Money::format((int) $campaign->goal_amount_minor, $locale, $campaign->currency) }}</div>
                    <div><strong>{{ __('site.remaining') }}:</strong> {{ \App\Support\Money::format(max(0, (int) $campaign->goal_amount_minor - $campaign->confirmedMinor()), $locale, $campaign->currency) }}</div>
                @endif
            </div>
            <div class="progress-bar" role="progressbar" aria-valuenow="{{ round($campaign->progressPercent()) }}" aria-valuemin="0" aria-valuemax="100">
                <div class="progress-fill" style="width: {{ $campaign->progressPercent() }}%"></div>
            </div>

            @if($campaign->loc('description', $locale))
                <div class="rich-content" style="margin-block-start:24px">{!! $campaign->loc('description', $locale) !!}</div>
            @endif

            <hr style="margin-block:32px;border-color:var(--line)">
            <p class="small">{{ __('site.transparency_note') }}</p>

            <h2>{{ __('site.recent_donations') }}</h2>
            @if($recentDonations->isEmpty())
                <p class="empty-note">{{ __('site.no_donations_yet') }}</p>
            @else
                <div class="table-wrap">
                    <table class="data-table">
                        <thead><tr><th>{{ __('admin.donor_name') }}</th><th>{{ __('site.expense_amount') }}</th><th>{{ __('site.published_at') }}</th></tr></thead>
                        <tbody>
                        @foreach($recentDonations as $donation)
                            <tr>
                                <td>{{ $donation->displayDonorName() }}</td>
                                <td>{{ \App\Support\Money::format((int) $donation->amount_minor, $locale, $donation->currency) }}</td>
                                <td>{{ \App\Support\Jalali::format($donation->created_at, $locale) }}</td>
                            </tr>
                        @endforeach
                        </tbody>
                    </table>
                </div>
            @endif

            <h2 style="margin-block-start:28px">{{ __('site.approved_expenses') }}</h2>
            @if($approvedExpenses->isEmpty())
                <p class="empty-note">{{ __('site.no_expenses_yet') }}</p>
            @else
                <div class="table-wrap">
                    <table class="data-table">
                        <thead><tr><th>{{ __('site.expense_title') }}</th><th>{{ __('site.expense_amount') }}</th><th>{{ __('site.expense_date') }}</th></tr></thead>
                        <tbody>
                        @foreach($approvedExpenses as $expense)
                            <tr>
                                <td>{{ $expense->title }}</td>
                                <td>{{ \App\Support\Money::format((int) $expense->amount_minor, $locale, $expense->currency) }}</td>
                                <td>{{ $expense->approved_at ? \App\Support\Jalali::format($expense->approved_at, $locale) : '' }}</td>
                            </tr>
                        @endforeach
                        </tbody>
                    </table>
                </div>
            @endif

            <div style="margin-block-start:20px">
                <button type="button" class="btn" data-copy-link>{{ __('site.copy_link') }}</button>
                <span class="small" data-copy-status></span>
            </div>
        </div>

        <aside class="donate-box" id="donate">
            <h2>{{ __('site.donate_box_title') }}</h2>
            @if($errors->any())
                <div class="errors-box"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>
            @endif
            <form method="POST" action="/{{ $locale }}/campaigns/{{ $campaign->slug }}/donate">
                @csrf
                <input type="hidden" name="idempotency_key" value="{{ $idempotencyKey }}">
                <div class="donate-presets" data-presets>
                    @foreach([10000, 50000, 100000, 500000, 1000000] as $preset)
                        <button type="button" class="preset" data-toman="{{ $preset }}">{{ \App\Support\Money::format($preset * 10, $locale, 'IRR') }}</button>
                    @endforeach
                </div>
                <div class="field">
                    <label for="amount_toman">{{ __('site.amount_label') }}</label>
                    <input id="amount_toman" name="amount_toman" type="number" min="100" step="1" required value="{{ old('amount_toman') }}" inputmode="numeric">
                    <div class="small">{{ __('site.amount_hint') }}</div>
                </div>
                <div class="field">
                    <label for="donor_name">{{ __('site.donor_name_optional') }}</label>
                    <input id="donor_name" name="donor_name" type="text" maxlength="120" value="{{ old('donor_name') }}">
                </div>
                <div class="form-grid">
                    <div class="field">
                        <label for="donor_phone">{{ __('site.donor_phone_optional') }}</label>
                        <input id="donor_phone" name="donor_phone" type="tel" maxlength="30" value="{{ old('donor_phone') }}">
                    </div>
                    <div class="field">
                        <label for="donor_email">{{ __('site.donor_email_optional') }}</label>
                        <input id="donor_email" name="donor_email" type="email" maxlength="255" value="{{ old('donor_email') }}">
                    </div>
                </div>
                <label style="display:flex;gap:8px;align-items:center;margin-block-end:14px">
                    <input type="checkbox" name="is_anonymous" value="1" {{ old('is_anonymous') ? 'checked' : '' }}>
                    {{ __('site.donate_as_anonymous') }}
                </label>
                <button class="btn-donate" type="submit" style="inline-size:100%;border:0;cursor:pointer;justify-content:center">{{ __('site.donate_button') }}</button>
                <p class="small" style="margin-block-start:10px">{{ __('site.secure_note') }}</p>
            </form>
        </aside>
    </div>

    @if($related->isNotEmpty())
        <section style="margin-block-start:40px">
            <h2>{{ __('site.related_campaigns') }}</h2>
            <div class="news-grid">
                @foreach($related as $relatedCampaign)
                    @include('partials.campaign-card', ['campaign' => $relatedCampaign])
                @endforeach
            </div>
        </section>
    @endif
</section>
@endsection
