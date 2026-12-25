@extends('layouts.admin')
@section('title', __('admin.users'))
@section('heading', __('admin.users'))
@section('content')
    <div class="card">
        <p><a class="btn btn-primary" href="{{ route('admin.users.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap">
            <table class="data-table">
                <thead><tr><th>{{ __('admin.name') }}</th><th>{{ __('admin.email') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.permissions') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
                <tbody>
                @forelse($users as $user)
                    <tr>
                        <td>{{ $user->display_name }} @if($user->is_super_admin)<span class="badge badge-amber">★</span>@endif</td>
                        <td>{{ $user->email }}</td>
                        <td><span class="badge {{ $user->status === 'active' ? 'badge-green' : 'badge-red' }}">{{ $user->status === 'active' ? __('admin.active') : __('admin.disabled') }}</span></td>
                        <td>{{ $user->permission_grants_count }}</td>
                        <td class="actions-cell">
                            <a class="btn btn-small" href="{{ route('admin.users.edit', $user) }}">{{ __('admin.edit') }}</a>
                            @if(auth()->user()->canDoAnyScope('users', 'update'))
                                <form method="POST" action="{{ route('admin.users.mfa-reset', $user) }}" data-confirm="{{ __('admin.confirm_action') }}">
                                    @csrf
                                    <button class="btn btn-small" type="submit">{{ __('admin.reset_mfa') }}</button>
                                </form>
                            @endif
                        </td>
                    </tr>
                @empty
                    <tr><td colspan="5">{{ __('admin.no_records') }}</td></tr>
                @endforelse
                </tbody>
            </table>
        </div>
        {{ $users->links() }}
    </div>
@endsection
