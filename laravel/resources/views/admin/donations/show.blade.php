@extends('layouts.admin')
@section('title', __('admin.donations'))
@section('heading', __('admin.donations'))
@section('content')
    <div class="card">
        <div class="table-wrap"><table class="data-table">
            <tbody>
                <tr><th>{{ __('admin.reference') }}</th><td dir="ltr">{{ $donation->reference_code }}</td></tr>
                <tr><th>{{ __('admin.campaigns') }}</th><td>{{ $donation->campaign?->loc('title', 'fa') }}</td></tr>
                <tr><th>{{ __('admin.amount') }}</th><td>{{ \App\Support\Money::format((int) $donation->amount_minor, $locale, $donation->currency) }}</td></tr>
                <tr><th>{{ __('admin.method') }}</th><td>{{ $donation->method }} @if($donation->gateway_ref)({{ $donation->gateway_ref }})@endif</td></tr>
                <tr><th>{{ __('admin.status') }}</th><td><span class="badge">{{ $donation->status }}</span></td></tr>
                <tr><th>{{ __('admin.donor_name') }}</th><td>{{ $donation->is_anonymous ? __('admin.anonymous') : $donation->donor_name }}</td></tr>
                @if($canSensitive)
                    <tr><th>{{ __('admin.donor_phone') }}</th><td dir="ltr">{{ $donation->donor_phone }}</td></tr>
                    <tr><th>{{ __('admin.donor_email') }}</th><td>{{ $donation->donor_email }}</td></tr>
                @else
                    <tr><th>{{ __('admin.donor_phone') }}</th><td colspan="1"><span class="badge badge-gray">{{ __('admin.sensitive_hidden') }}</span></td></tr>
                @endif
                <tr><th>{{ __('admin.reason') }}</th><td>{{ $donation->note }}</td></tr>
                <tr><th>{{ __('site.published_at') }}</th><td>{{ $donation->created_at }}</td></tr>
            </tbody>
        </table></div>
    </div>
    <div class="card">
        <h2>{{ __('admin.attachments') }}</h2>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Provider</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.amount') }}</th><th>{{ __('site.published_at') }}</th></tr></thead>
            <tbody>
            @forelse($donation->attempts as $attempt)
                <tr><td>{{ $attempt->provider }}</td><td>{{ $attempt->status }}</td><td>{{ $attempt->amount_minor }}</td><td>{{ $attempt->created_at }}</td></tr>
            @empty
                <tr><td colspan="4">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        <p style="margin-top:12px"><a class="btn" href="{{ route('admin.donations.index') }}">{{ __('admin.back_to_list') }}</a></p>
    </div>
@endsection
