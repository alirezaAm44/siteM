@extends('layouts.admin')
@section('title', __('admin.contact_inbox'))
@section('heading', __('admin.contact_inbox'))
@section('content')
    <div class="card">
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.name') }}</th><th>{{ __('admin.email') }}</th><th>{{ __('site.subject') }}</th><th>{{ __('site.published_at') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($messages as $message)
                <tr>
                    <td>{{ $message->name }} @unless($message->is_read)<span class="badge badge-amber">●</span>@endunless</td>
                    <td>{{ $message->email }}</td><td>{{ $message->subject }}</td><td>{{ $message->created_at }}</td>
                    <td class="actions-cell">
                        <a class="btn btn-small" href="{{ route('admin.contact.show', $message) }}">{{ __('site.read_more') }}</a>
                        <form method="POST" action="{{ route('admin.contact.destroy', $message) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                    </td>
                </tr>
            @empty
                <tr><td colspan="5">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $messages->links() }}
    </div>
@endsection
