@extends('layouts.admin')
@section('title', __('admin.expenses'))
@section('heading', __('admin.expenses'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $expense->exists ? route('admin.expenses.update', $expense) : route('admin.expenses.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }} *</label>
                    <select id="campaign_id" name="campaign_id" required>
                        <option value="">—</option>
                        @foreach($campaigns as $campaign)
                            <option value="{{ $campaign->id }}" {{ (string) old('campaign_id', $expense->campaign_id) === (string) $campaign->id ? 'selected' : '' }}>{{ $campaign->loc('title', 'fa') }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="title">{{ __('admin.title') }} *</label><input id="title" name="title" type="text" required value="{{ old('title', $expense->title) }}"></div>
                <div class="field"><label for="amount_minor">{{ __('admin.amount') }} *</label><input id="amount_minor" name="amount_minor" type="number" min="1" required value="{{ old('amount_minor', $expense->amount_minor) }}"></div>
                <div class="field"><label for="currency">Currency</label><input id="currency" name="currency" type="text" maxlength="10" value="{{ old('currency', $expense->currency ?? 'IRR') }}"></div>
                <div class="field"><label for="document_media_id">{{ __('admin.financial_documents') }}</label>
                    <select id="document_media_id" name="document_media_id">
                        <option value="">—</option>
                        @foreach($mediaOptions as $media)
                            <option value="{{ $media->id }}" {{ (string) old('document_media_id', $expense->document_media_id) === (string) $media->id ? 'selected' : '' }}>#{{ $media->id }} {{ $media->original_name }}</option>
                        @endforeach
                    </select>
                    <div class="hint">{{ __('admin.campaign_documents_hint') }}</div>
                </div>
            </div>
            <div class="field"><label for="description">{{ __('admin.reason') }}</label><textarea id="description" name="description" rows="3">{{ old('description', $expense->description) }}</textarea></div>
            <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
            <a class="btn" href="{{ route('admin.expenses.index') }}">{{ __('admin.cancel') }}</a>
        </form>
    </div>
@endsection
