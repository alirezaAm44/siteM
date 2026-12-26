@extends('layouts.admin')
@section('title', __('admin.news'))
@section('heading', __('admin.news'))
@section('content')
    <div class="card">
        <p><a class="btn btn-primary" href="{{ route('admin.news.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.title') }}</th><th>{{ __('admin.slug') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($posts as $post)
                <tr>
                    <td>{{ $post->loc('title', 'fa') }}</td><td dir="ltr">{{ $post->slug }}</td>
                    <td><span class="badge {{ $post->status === 'published' ? 'badge-green' : 'badge-gray' }}">{{ $post->status }}</span></td>
                    <td class="actions-cell">
                        <a class="btn btn-small" href="{{ route('admin.news.edit', $post) }}">{{ __('admin.edit') }}</a>
                        @if($post->status === 'published')
                            <form method="POST" action="{{ route('admin.news.unpublish', $post) }}">@csrf<button class="btn btn-small" type="submit">{{ __('admin.unpublish') }}</button></form>
                        @else
                            <form method="POST" action="{{ route('admin.news.publish', $post) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.publish') }}</button></form>
                        @endif
                        <form method="POST" action="{{ route('admin.news.destroy', $post) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                    </td>
                </tr>
            @empty
                <tr><td colspan="4">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $posts->links() }}
    </div>
@endsection
