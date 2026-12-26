@extends('layouts.admin')
@section('title', __('admin.media'))
@section('heading', __('admin.media'))
@section('content')
    <div class="card">
        <h2>{{ __('admin.upload_file') }}</h2>
        <form method="POST" action="{{ route('admin.media.store') }}" enctype="multipart/form-data">
            @csrf
            <div class="form-grid">
                <div class="field">
                    <label for="file">File *</label>
                    <input id="file" name="file" type="file" required accept=".jpg,.jpeg,.png,.webp,.gif,.pdf" data-file-label="#file-name">
                    <div class="hint" id="file-name">JPEG/PNG/WebP/GIF/PDF — max 10 MB. Type is detected from file bytes; images are re-encoded.</div>
                </div>
                <div class="field"><label for="visibility">{{ __('admin.visibility') }}</label>
                    <select id="visibility" name="visibility">
                        <option value="public">{{ __('admin.visibility_public') }}</option>
                        <option value="private">{{ __('admin.visibility_private') }}</option>
                    </select>
                </div>
                <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }}</label>
                    <select id="campaign_id" name="campaign_id">
                        <option value="">—</option>
                        @foreach($campaigns as $campaign)<option value="{{ $campaign->id }}">{{ $campaign->loc('title', 'fa') }}</option>@endforeach
                    </select>
                    <div class="hint">{{ __('admin.campaign_documents_hint') }}</div>
                </div>
            </div>
            <div class="form-grid">
                <div class="field"><label for="alt_fa">Alt FA</label><input id="alt_fa" name="alt_fa" type="text"></div>
                <div class="field"><label for="alt_en">Alt EN</label><input id="alt_en" name="alt_en" type="text"></div>
                <div class="field"><label for="alt_ar">Alt AR</label><input id="alt_ar" name="alt_ar" type="text"></div>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.upload_file') }}</button>
        </form>
    </div>

    <div class="card">
        <form method="GET" class="filter-bar">
            <div class="field"><label for="q">{{ __('admin.search') }}</label><input id="q" name="q" type="search" value="{{ request('q') }}"></div>
            <div class="field"><label for="visibility_filter">{{ __('admin.visibility') }}</label>
                <select id="visibility_filter" name="visibility">
                    <option value="">—</option>
                    <option value="public" {{ request('visibility') === 'public' ? 'selected' : '' }}>{{ __('admin.visibility_public') }}</option>
                    <option value="private" {{ request('visibility') === 'private' ? 'selected' : '' }}>{{ __('admin.visibility_private') }}</option>
                </select>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.filter') }}</button>
        </form>

        <div class="media-grid">
            @forelse($media as $asset)
                <div class="media-thumb">
                    @if($asset->mime !== 'application/pdf' && $asset->publicUrl())
                        <img src="{{ $asset->publicUrl() }}" alt="{{ $asset->altFor($locale) }}">
                    @else
                        <div style="block-size:120px;display:grid;place-items:center;background:var(--mint);border-radius:9px;font-weight:800">{{ strtoupper(pathinfo($asset->path, PATHINFO_EXTENSION)) }}</div>
                    @endif
                    <div class="small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="{{ $asset->original_name }}">{{ $asset->original_name }}</div>
                    <div>
                        <span class="badge {{ $asset->visibility === 'private' ? 'badge-amber' : 'badge-green' }}">{{ $asset->visibility }}</span>
                        <span class="small">{{ number_format($asset->size_bytes / 1024) }} KB</span>
                    </div>
                    <div class="actions-cell" style="margin-top:8px">
                        <a class="btn btn-small" href="{{ route('admin.media.download', $asset) }}">{{ __('admin.download') }}</a>
                        <form method="POST" action="{{ route('admin.media.destroy', $asset) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                    </div>
                </div>
            @empty
                <p>{{ __('admin.no_records') }}</p>
            @endforelse
        </div>
        {{ $media->links() }}
    </div>
@endsection
