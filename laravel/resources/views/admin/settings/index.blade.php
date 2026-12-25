@extends('layouts.admin')
@section('title', __('admin.settings'))
@section('heading', __('admin.settings'))
@section('content')
    <div class="card">
        <p class="hint">{{ __('admin.site_settings_hint') }}</p>
        <form method="POST" action="{{ route('admin.settings.update') }}">
            @csrf
            @foreach($localizedKeys as $key)
                <fieldset style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-block-end:14px">
                    <legend style="font-weight:700;padding-inline:6px">{{ $key }}</legend>
                    <div class="form-grid">
                        @foreach(['fa', 'ar', 'en'] as $loc)
                            <div class="field">
                                <label for="{{ $key }}_{{ $loc }}">{{ $key }} ({{ $loc }})</label>
                                <input id="{{ $key }}_{{ $loc }}" name="{{ $key }}_{{ $loc }}" type="text" value="{{ is_array($values[$key] ?? null) ? ($values[$key][$loc] ?? '') : ($values[$key] ?? '') }}">
                            </div>
                        @endforeach
                    </div>
                </fieldset>
            @endforeach
            <div class="form-grid">
                <div class="field"><label for="contactEmail">{{ __('site.your_email') }}</label><input id="contactEmail" name="contactEmail" type="email" dir="ltr" value="{{ is_scalar($values['contactEmail'] ?? null) ? $values['contactEmail'] : '' }}"></div>
                <div class="field"><label for="contactPhone">{{ __('site.your_phone') }}</label><input id="contactPhone" name="contactPhone" type="text" dir="ltr" value="{{ is_scalar($values['contactPhone'] ?? null) ? $values['contactPhone'] : '' }}"></div>
            </div>
            <div class="field">
                <label for="socialLinks">{{ __('admin.social_links_json') }}</label>
                <textarea id="socialLinks" name="socialLinks" rows="3" dir="ltr">{{ isset($values['socialLinks']) && is_array($values['socialLinks']) ? json_encode($values['socialLinks'], JSON_UNESCAPED_SLASHES) : '' }}</textarea>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
        </form>
    </div>
@endsection
