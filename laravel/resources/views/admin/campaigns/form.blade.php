@extends('layouts.admin')
@section('title', __('admin.campaigns'))
@section('heading', __('admin.campaigns'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $campaign->exists ? route('admin.campaigns.update', $campaign->id) : route('admin.campaigns.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="slug">{{ __('admin.slug') }} *</label><input id="slug" name="slug" type="text" required dir="ltr" value="{{ old('slug', $campaign->slug) }}"></div>
                <div class="field"><label for="category_id">{{ __('admin.category') }}</label>
                    <select id="category_id" name="category_id">
                        <option value="">—</option>
                        @foreach($categories as $category)
                            <option value="{{ $category->id }}" {{ (string) old('category_id', $campaign->category_id) === (string) $category->id ? 'selected' : '' }}>{{ $category->nameFor($locale) }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="series_id">{{ __('admin.series_label') }}</label>
                    <select id="series_id" name="series_id">
                        <option value="">—</option>
                        @foreach($seriesList as $item)
                            <option value="{{ $item->id }}" {{ (string) old('series_id', $campaign->series_id) === (string) $item->id ? 'selected' : '' }}>{{ $item->nameFor($locale) }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="goal_amount_minor">{{ __('admin.goal_amount') }}</label><input id="goal_amount_minor" name="goal_amount_minor" type="number" min="0" value="{{ old('goal_amount_minor', $campaign->goal_amount_minor) }}"></div>
                <div class="field"><label for="currency">Currency</label><input id="currency" name="currency" type="text" maxlength="10" value="{{ old('currency', $campaign->currency ?? 'IRR') }}"></div>
                <div class="field"><label for="cover_media_id">{{ __('admin.cover_image') }}</label>
                    <select id="cover_media_id" name="cover_media_id">
                        <option value="">—</option>
                        @foreach($mediaOptions as $media)
                            <option value="{{ $media->id }}" {{ (string) old('cover_media_id', $campaign->cover_media_id) === (string) $media->id ? 'selected' : '' }}>#{{ $media->id }} {{ $media->original_name }} ({{ $media->mime }})</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="sort_order">{{ __('admin.sort_order') }}</label><input id="sort_order" name="sort_order" type="number" min="0" value="{{ old('sort_order', $campaign->sort_order ?? 0) }}"></div>
                <div class="field"><label for="starts_at">{{ __('admin.starts_at') }}</label><input id="starts_at" name="starts_at" type="datetime-local" value="{{ old('starts_at', $campaign->starts_at?->format('Y-m-d\TH:i')) }}"></div>
                <div class="field"><label for="ends_at">{{ __('admin.ends_at') }}</label><input id="ends_at" name="ends_at" type="datetime-local" value="{{ old('ends_at', $campaign->ends_at?->format('Y-m-d\TH:i')) }}"></div>
            </div>
            <label class="checkbox-row" style="margin-block-end:16px"><input type="checkbox" name="featured" value="1" {{ old('featured', $campaign->featured) ? 'checked' : '' }}> {{ __('admin.featured') }}</label>

            @include('admin.partials.translation-tabs', [
                'fields' => [
                    ['name' => 'title', 'label' => __('admin.title'), 'type' => 'text'],
                    ['name' => 'short_description', 'label' => 'Short description', 'type' => 'textarea'],
                    ['name' => 'description', 'label' => 'Description (HTML)', 'type' => 'rich'],
                    ['name' => 'meta_title', 'label' => 'Meta title', 'type' => 'text'],
                    ['name' => 'meta_description', 'label' => 'Meta description', 'type' => 'textarea'],
                ],
                'entityType' => 'campaign',
                'entityId' => $campaign->id,
            ])

            <p style="margin-top:16px">
                <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
                <a class="btn" href="{{ route('admin.campaigns.index') }}">{{ __('admin.cancel') }}</a>
            </p>
        </form>
    </div>
@endsection
