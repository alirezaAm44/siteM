@extends('layouts.admin')
@section('title', __('admin.campaigns'))
@section('heading', __('admin.campaigns'))
@section('content')
    <div class="card">
        <form method="GET" class="filter-bar">
            <div class="field"><label for="q">{{ __('admin.search') }}</label><input id="q" name="q" type="search" value="{{ request('q') }}"></div>
            <div class="field"><label for="status">{{ __('admin.status') }}</label>
                <select id="status" name="status">
                    <option value="">—</option>
                    @foreach(['draft', 'published', 'archived'] as $s)
                        <option value="{{ $s }}" {{ request('status') === $s ? 'selected' : '' }}>{{ $s }}</option>
                    @endforeach
                </select>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.filter') }}</button>
        </form>
        <p><a class="btn btn-primary" href="{{ route('admin.campaigns.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.title') }}</th><th>{{ __('admin.slug') }}</th><th>{{ __('admin.category') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($campaigns as $campaign)
                <tr>
                    <td>{{ $campaign->loc('title', 'fa') }}</td>
                    <td dir="ltr">{{ $campaign->slug }}</td>
                    <td>{{ $campaign->category?->nameFor($locale) }}</td>
                    <td><span class="badge {{ $campaign->status === 'published' ? 'badge-green' : ($campaign->status === 'archived' ? 'badge-gray' : 'badge-amber') }}">{{ $campaign->status }}</span>@if($campaign->featured) ★@endif</td>
                    <td class="actions-cell">
                        <a class="btn btn-small" href="{{ route('admin.campaigns.edit', $campaign->id) }}">{{ __('admin.edit') }}</a>
                        @if($campaign->status === 'published')
                            <form method="POST" action="{{ route('admin.campaigns.unpublish', $campaign->id) }}">@csrf<button class="btn btn-small" type="submit">{{ __('admin.unpublish') }}</button></form>
                        @else
                            <form method="POST" action="{{ route('admin.campaigns.publish', $campaign->id) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.publish') }}</button></form>
                        @endif
                        <form method="POST" action="{{ route('admin.campaigns.destroy', $campaign->id) }}" data-confirm="{{ __('admin.confirm_action') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.archive') }}</button></form>
                    </td>
                </tr>
            @empty
                <tr><td colspan="5">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $campaigns->links() }}
    </div>
@endsection
