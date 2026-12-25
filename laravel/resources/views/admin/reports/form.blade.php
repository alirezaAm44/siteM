@extends('layouts.admin')
@section('title', __('admin.reports'))
@section('heading', __('admin.reports'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $report->exists ? route('admin.reports.update', $report) : route('admin.reports.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="slug">{{ __('admin.slug') }} *</label><input id="slug" name="slug" type="text" required dir="ltr" value="{{ old('slug', $report->slug) }}"></div>
                <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }}</label>
                    <select id="campaign_id" name="campaign_id">
                        <option value="">{{ __('site.organization_report') }}</option>
                        @foreach($campaigns as $campaign)
                            <option value="{{ $campaign->id }}" {{ (string) old('campaign_id', $report->campaign_id) === (string) $campaign->id ? 'selected' : '' }}>{{ $campaign->loc('title', 'fa') }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="period_start">{{ __('admin.period_start') }} *</label><input id="period_start" name="period_start" type="date" required value="{{ old('period_start', $report->period_start?->format('Y-m-d')) }}"></div>
                <div class="field"><label for="period_end">{{ __('admin.period_end') }} *</label><input id="period_end" name="period_end" type="date" required value="{{ old('period_end', $report->period_end?->format('Y-m-d')) }}"></div>
            </div>
            @include('admin.partials.translation-tabs', [
                'fields' => [
                    ['name' => 'title', 'label' => __('admin.title'), 'type' => 'text'],
                    ['name' => 'summary', 'label' => 'Summary (HTML)', 'type' => 'rich'],
                ],
                'entityType' => 'public_report',
                'entityId' => $report->id,
            ])
            <p style="margin-top:16px"><button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button> <a class="btn" href="{{ route('admin.reports.index') }}">{{ __('admin.cancel') }}</a></p>
        </form>
    </div>
@endsection
