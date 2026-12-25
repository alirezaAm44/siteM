@extends('layouts.admin')
@section('title', __('admin.news'))
@section('heading', __('admin.news'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $post->exists ? route('admin.news.update', $post) : route('admin.news.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="slug">{{ __('admin.slug') }} *</label><input id="slug" name="slug" type="text" required dir="ltr" value="{{ old('slug', $post->slug) }}"></div>
                <div class="field"><label for="cover_media_id">{{ __('admin.cover_image') }}</label>
                    <select id="cover_media_id" name="cover_media_id">
                        <option value="">—</option>
                        @foreach($mediaOptions as $media)
                            <option value="{{ $media->id }}" {{ (string) old('cover_media_id', $post->cover_media_id) === (string) $media->id ? 'selected' : '' }}>#{{ $media->id }} {{ $media->original_name }}</option>
                        @endforeach
                    </select>
                </div>
            </div>
            @include('admin.partials.translation-tabs', [
                'fields' => [
                    ['name' => 'title', 'label' => __('admin.title'), 'type' => 'text'],
                    ['name' => 'excerpt', 'label' => 'Excerpt', 'type' => 'textarea'],
                    ['name' => 'body', 'label' => 'Body (HTML)', 'type' => 'rich'],
                    ['name' => 'meta_title', 'label' => 'Meta title', 'type' => 'text'],
                    ['name' => 'meta_description', 'label' => 'Meta description', 'type' => 'textarea'],
                ],
                'entityType' => 'news',
                'entityId' => $post->id,
            ])
            <p style="margin-top:16px"><button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button> <a class="btn" href="{{ route('admin.news.index') }}">{{ __('admin.cancel') }}</a></p>
        </form>
    </div>
@endsection
