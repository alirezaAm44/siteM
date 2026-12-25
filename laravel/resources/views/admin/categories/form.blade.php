@extends('layouts.admin')
@section('title', __('admin.categories'))
@section('heading', __('admin.categories'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $category->exists ? route('admin.categories.update', $category) : route('admin.categories.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="slug">{{ __('admin.slug') }} *</label><input id="slug" name="slug" type="text" required dir="ltr" value="{{ old('slug', $category->slug) }}"></div>
                <div class="field"><label for="sort_order">{{ __('admin.sort_order') }}</label><input id="sort_order" name="sort_order" type="number" min="0" value="{{ old('sort_order', $category->sort_order ?? 0) }}"></div>
            </div>
            <div class="form-grid">
                <div class="field"><label for="name_fa">FA *</label><input id="name_fa" name="name_fa" type="text" required value="{{ old('name_fa', $category->name_fa) }}"></div>
                <div class="field"><label for="name_en">EN</label><input id="name_en" name="name_en" type="text" value="{{ old('name_en', $category->name_en) }}"></div>
                <div class="field"><label for="name_ar">AR</label><input id="name_ar" name="name_ar" type="text" value="{{ old('name_ar', $category->name_ar) }}"></div>
            </div>
            <label class="checkbox-row"><input type="checkbox" name="is_active" value="1" {{ old('is_active', $category->exists ? $category->is_active : true) ? 'checked' : '' }}> {{ __('admin.active') }}</label>
            <p style="margin-top:14px">
                <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
                <a class="btn" href="{{ route('admin.categories.index') }}">{{ __('admin.cancel') }}</a>
            </p>
        </form>
    </div>
@endsection
