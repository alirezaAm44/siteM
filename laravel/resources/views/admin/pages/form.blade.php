@extends('layouts.admin')
@section('title', __('admin.pages'))
@section('heading', __('admin.pages'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $page->exists ? route('admin.pages.update', $page) : route('admin.pages.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="slug">{{ __('admin.slug') }} *</label><input id="slug" name="slug" type="text" required dir="ltr" value="{{ old('slug', $page->slug) }}"></div>
                <div class="field"><label for="sort_order">{{ __('admin.sort_order') }}</label><input id="sort_order" name="sort_order" type="number" min="0" value="{{ old('sort_order', $page->sort_order ?? 0) }}"></div>
            </div>
            @include('admin.partials.translation-tabs', [
                'fields' => [
                    ['name' => 'title', 'label' => __('admin.title'), 'type' => 'text'],
                    ['name' => 'body', 'label' => 'Body (HTML)', 'type' => 'rich'],
                    ['name' => 'meta_title', 'label' => 'Meta title', 'type' => 'text'],
                    ['name' => 'meta_description', 'label' => 'Meta description', 'type' => 'textarea'],
                ],
                'entityType' => 'page',
                'entityId' => $page->id,
            ])
            <p style="margin-top:16px"><button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button> <a class="btn" href="{{ route('admin.pages.index') }}">{{ __('admin.cancel') }}</a></p>
        </form>
    </div>
@endsection
