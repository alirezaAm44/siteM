@extends('layouts.admin')
@section('title', __('admin.series'))
@section('heading', __('admin.series'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $series->exists ? route('admin.series.update', $series) : route('admin.series.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="slug">{{ __('admin.slug') }} *</label><input id="slug" name="slug" type="text" required dir="ltr" value="{{ old('slug', $series->slug) }}"></div>
                <div class="field"><label for="sort_order">{{ __('admin.sort_order') }}</label><input id="sort_order" name="sort_order" type="number" min="0" value="{{ old('sort_order', $series->sort_order ?? 0) }}"></div>
            </div>
            <div class="form-grid">
                <div class="field"><label for="name_fa">FA *</label><input id="name_fa" name="name_fa" type="text" required value="{{ old('name_fa', $series->name_fa) }}"></div>
                <div class="field"><label for="name_en">EN</label><input id="name_en" name="name_en" type="text" value="{{ old('name_en', $series->name_en) }}"></div>
                <div class="field"><label for="name_ar">AR</label><input id="name_ar" name="name_ar" type="text" value="{{ old('name_ar', $series->name_ar) }}"></div>
            </div>
            <label class="checkbox-row"><input type="checkbox" name="is_active" value="1" {{ old('is_active', $series->exists ? $series->is_active : true) ? 'checked' : '' }}> {{ __('admin.active') }}</label>
            <p style="margin-top:14px">
                <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
                <a class="btn" href="{{ route('admin.series.index') }}">{{ __('admin.cancel') }}</a>
            </p>
        </form>
    </div>
@endsection
