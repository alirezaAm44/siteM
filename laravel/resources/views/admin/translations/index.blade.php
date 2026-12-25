@extends('layouts.admin')
@section('title', __('admin.translations'))
@section('heading', __('admin.translations'))
@section('content')
    @if($aiConfigured)
        <div class="alert-success">{{ __('admin.ai_configured') }}: <span dir="ltr">{{ $provider }}</span></div>
    @else
        <div class="errors-box">{{ __('admin.ai_not_configured') }}</div>
    @endif

    <div class="card">
        <h2>{{ __('admin.create_job') }}</h2>
        <form method="POST" action="{{ route('admin.translations.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field"><label for="entity_type">{{ __('admin.entity_type') }} *</label>
                    <select id="entity_type" name="entity_type" required>
                        @foreach($entityTypes as $type)<option value="{{ $type }}" {{ ($preselect['entity_type'] ?? '') === $type ? 'selected' : '' }}>{{ $type }}</option>@endforeach
                    </select>
                </div>
                <div class="field"><label for="entity_id">{{ __('admin.entity_id') }} *</label><input id="entity_id" name="entity_id" type="number" min="1" required value="{{ $preselect['entity_id'] ?? '' }}"></div>
                <div class="field"><label for="target_locale">{{ __('admin.target_locale') }} *</label>
                    <select id="target_locale" name="target_locale">
                        <option value="en" {{ ($preselect['target_locale'] ?? '') === 'en' ? 'selected' : '' }}>English</option>
                        <option value="ar" {{ ($preselect['target_locale'] ?? '') === 'ar' ? 'selected' : '' }}>العربية</option>
                    </select>
                </div>
            </div>
            <label class="checkbox-row"><input type="checkbox" name="force_overwrite" value="1"> {{ __('admin.force_overwrite') }}</label>
            <p style="margin-top:12px"><button class="btn btn-primary" type="submit">{{ __('admin.create_job') }}</button></p>
        </form>
    </div>

    <div class="card">
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>ID</th><th>{{ __('admin.entity_type') }}</th><th>{{ __('admin.entity_id') }}</th><th>{{ __('admin.target_locale') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($jobs as $job)
                <tr>
                    <td>{{ $job->id }}</td><td>{{ $job->entity_type }}</td><td>{{ $job->entity_id }}</td><td>{{ $job->target_locale }}</td>
                    <td><span class="badge {{ $job->status === 'applied' ? 'badge-green' : ($job->status === 'failed' ? 'badge-red' : 'badge-amber') }}">{{ $job->status }}</span>
                        @if($job->error)<div class="hint">{{ $job->error }}</div>@endif
                    </td>
                    <td class="actions-cell">
                        @if($job->status === 'draft')
                            <form method="POST" action="{{ route('admin.translations.approve', $job) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.approve') }}</button></form>
                            <form method="POST" action="{{ route('admin.translations.reject', $job) }}">@csrf<button class="btn btn-small btn-danger" type="submit">{{ __('admin.reject') }}</button></form>
                        @endif
                        @if($job->status === 'failed')
                            <form method="POST" action="{{ route('admin.translations.retry', $job) }}">@csrf<button class="btn btn-small" type="submit">{{ __('admin.retry') }}</button></form>
                        @endif
                        @if($job->translated_payload)
                            <details class="payload"><summary>{{ __('admin.payload_preview') }}</summary><pre class="payload">{{ json_encode($job->translated_payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) }}</pre></details>
                        @endif
                    </td>
                </tr>
            @empty
                <tr><td colspan="6">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $jobs->links() }}
    </div>
@endsection
