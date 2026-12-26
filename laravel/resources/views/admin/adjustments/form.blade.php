@extends('layouts.admin')
@section('title', __('admin.adjustments'))
@section('heading', __('admin.adjustments'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ route('admin.adjustments.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }} *</label>
                    <select id="campaign_id" name="campaign_id" required>
                        <option value="">—</option>
                        @foreach($campaigns as $campaign)<option value="{{ $campaign->id }}">{{ $campaign->loc('title', 'fa') }}</option>@endforeach
                    </select>
                </div>
                <div class="field"><label for="amount_minor">{{ __('admin.amount') }} *</label><input id="amount_minor" name="amount_minor" type="number" required dir="ltr"><div class="hint">{{ __('admin.amount_signed_hint') }}</div></div>
            </div>
            <div class="field"><label for="reason">{{ __('admin.reason') }} *</label><textarea id="reason" name="reason" rows="3" required></textarea></div>
            <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
            <a class="btn" href="{{ route('admin.adjustments.index') }}">{{ __('admin.cancel') }}</a>
        </form>
    </div>
@endsection
