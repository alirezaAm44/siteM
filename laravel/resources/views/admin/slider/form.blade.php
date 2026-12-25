@extends('layouts.admin')
@section('title', __('admin.slider'))
@section('heading', __('admin.slider'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $item->exists ? route('admin.slider.update', $item) : route('admin.slider.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="media_id">{{ __('admin.media') }} *</label>
                    <select id="media_id" name="media_id" required>
                        <option value="">—</option>
                        @foreach($mediaOptions as $media)
                            <option value="{{ $media->id }}" {{ (string) old('media_id', $item->media_id) === (string) $media->id ? 'selected' : '' }}>#{{ $media->id }} {{ $media->original_name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field"><label for="link_url">Link URL</label><input id="link_url" name="link_url" type="text" dir="ltr" value="{{ old('link_url', $item->link_url) }}"></div>
                <div class="field"><label for="sort_order">{{ __('admin.sort_order') }}</label><input id="sort_order" name="sort_order" type="number" min="0" value="{{ old('sort_order', $item->sort_order ?? 0) }}"></div>
            </div>
            <div class="form-grid">
                <div class="field"><label for="caption_fa">Caption FA</label><input id="caption_fa" name="caption_fa" type="text" value="{{ old('caption_fa', $item->caption_fa) }}"></div>
                <div class="field"><label for="caption_en">Caption EN</label><input id="caption_en" name="caption_en" type="text" value="{{ old('caption_en', $item->caption_en) }}"></div>
                <div class="field"><label for="caption_ar">Caption AR</label><input id="caption_ar" name="caption_ar" type="text" value="{{ old('caption_ar', $item->caption_ar) }}"></div>
            </div>
            <label class="checkbox-row"><input type="checkbox" name="is_active" value="1" {{ old('is_active', $item->exists ? $item->is_active : true) ? 'checked' : '' }}> {{ __('admin.active') }}</label>
            <p style="margin-top:14px"><button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button> <a class="btn" href="{{ route('admin.slider.index') }}">{{ __('admin.cancel') }}</a></p>
        </form>
    </div>
@endsection
