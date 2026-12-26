@extends('layouts.admin')
@section('title', __('admin.pages'))
@section('heading', __('admin.pages'))
@section('content')
    <div class="card">
        <p><a class="btn btn-primary" href="{{ route('admin.pages.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.title') }}</th><th>{{ __('admin.slug') }}</th><th>{{ __('admin.sort_order') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($pages as $page)
                <tr>
                    <td>{{ $page->loc('title', 'fa') }}</td><td dir="ltr">{{ $page->slug }}</td><td>{{ $page->sort_order }}</td>
                    <td><span class="badge {{ $page->status === 'published' ? 'badge-green' : 'badge-gray' }}">{{ $page->status }}</span></td>
                    <td class="actions-cell">
                        <a class="btn btn-small" href="{{ route('admin.pages.edit', $page) }}">{{ __('admin.edit') }}</a>
                        @if($page->status === 'published')
                            <form method="POST" action="{{ route('admin.pages.unpublish', $page) }}">@csrf<button class="btn btn-small" type="submit">{{ __('admin.unpublish') }}</button></form>
                        @else
                            <form method="POST" action="{{ route('admin.pages.publish', $page) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.publish') }}</button></form>
                        @endif
                        <form method="POST" action="{{ route('admin.pages.destroy', $page) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                    </td>
                </tr>
            @empty
                <tr><td colspan="5">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
    </div>
@endsection
