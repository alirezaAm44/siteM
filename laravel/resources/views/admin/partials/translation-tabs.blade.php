{{-- Expects: $fields = [['name','label','type']...], $values = [...], optional $entityType, $entityId --}}
<p class="hint">{{ __('admin.translation_tabs_hint') }}</p>
<div class="tabs" data-tabs role="tablist">
    <button type="button" data-tab-target="fa" class="active">{{ __('admin.tab_fa') }}</button>
    <button type="button" data-tab-target="ar">{{ __('admin.tab_ar') }}</button>
    <button type="button" data-tab-target="en">{{ __('admin.tab_en') }}</button>
</div>
@foreach(['fa', 'ar', 'en'] as $tabLocale)
    <div class="tab-panel {{ $tabLocale === 'fa' ? 'active' : '' }}" data-tab-panel="{{ $tabLocale }}">
        @foreach($fields as $field)
            <div class="field">
                <label for="{{ $field['name'] }}_{{ $tabLocale }}">{{ $field['label'] }} ({{ $tabLocale }})</label>
                @if(($field['type'] ?? 'text') === 'rich')
                    <textarea id="{{ $field['name'] }}_{{ $tabLocale }}" name="{{ $field['name'] }}_{{ $tabLocale }}" rows="10">{{ old($field['name'].'_'.$tabLocale, $values[$field['name'].'_'.$tabLocale] ?? '') }}</textarea>
                    <div class="hint">HTML is allowed; scripts and unsafe markup are stripped on save.</div>
                @elseif(($field['type'] ?? 'text') === 'textarea')
                    <textarea id="{{ $field['name'] }}_{{ $tabLocale }}" name="{{ $field['name'] }}_{{ $tabLocale }}" rows="4">{{ old($field['name'].'_'.$tabLocale, $values[$field['name'].'_'.$tabLocale] ?? '') }}</textarea>
                @else
                    <input id="{{ $field['name'] }}_{{ $tabLocale }}" type="text" name="{{ $field['name'] }}_{{ $tabLocale }}" value="{{ old($field['name'].'_'.$tabLocale, $values[$field['name'].'_'.$tabLocale] ?? '') }}">
                @endif
            </div>
        @endforeach
    </div>
@endforeach
@if(!empty($entityType) && !empty($entityId) && auth()->user()?->canDoAnyScope('translations', 'update'))
    <p class="hint">
        {{ __('admin.ai_translate_shortcut') }}:
        <a href="{{ route('admin.translations.index', ['entity_type' => $entityType, 'entity_id' => $entityId, 'target_locale' => 'en']) }}">EN</a>
        ·
        <a href="{{ route('admin.translations.index', ['entity_type' => $entityType, 'entity_id' => $entityId, 'target_locale' => 'ar']) }}">AR</a>
    </p>
@endif
