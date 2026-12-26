@extends('layouts.admin')
@section('title', __('admin.record_manual_donation'))
@section('heading', __('admin.record_manual_donation'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ route('admin.donations.store-manual') }}">
            @csrf
            <input type="hidden" name="idempotency_key" value="{{ \Illuminate\Support\Str::uuid() }}">
            <div class="form-grid">
                <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }} *</label>
                    <select id="campaign_id" name="campaign_id" required>
                        <option value="">—</option>
                        @foreach($campaigns as $campaign)
                            <option value="{{ $campaign->id }}">{{ $campaign->loc('title', 'fa') }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="amount_minor">{{ __('admin.amount') }} *</label><input id="amount_minor" name="amount_minor" type="number" min="1" required dir="ltr"></div>
                <div class="field"><label for="donor_name">{{ __('admin.donor_name') }}</label><input id="donor_name" name="donor_name" type="text"></div>
                <div class="field"><label for="donor_phone">{{ __('admin.donor_phone') }}</label><input id="donor_phone" name="donor_phone" type="text"></div>
                <div class="field"><label for="donor_email">{{ __('admin.donor_email') }}</label><input id="donor_email" name="donor_email" type="email"></div>
            </div>
            <div class="field"><label for="note">{{ __('admin.reason') }}</label><textarea id="note" name="note" rows="3"></textarea></div>
            <label class="checkbox-row"><input type="checkbox" name="is_anonymous" value="1"> {{ __('admin.anonymous') }}</label>
            <p style="margin-top:14px"><button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button></p>
        </form>
    </div>
@endsection
