@extends('layouts.admin')
@section('title', __('admin.adjustments'))
@section('heading', __('admin.adjustments'))
@section('content')
    <div class="card">
        <p><a class="btn btn-primary" href="{{ route('admin.adjustments.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.campaigns') }}</th><th>{{ __('admin.amount') }}</th><th>{{ __('admin.reason') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($adjustments as $adjustment)
                <tr>
                    <td>{{ $adjustment->campaign?->loc('title', 'fa') }}</td>
                    <td dir="ltr">{{ $adjustment->amount_minor }}</td>
                    <td>{{ $adjustment->reason }}</td>
                    <td>
                        <form method="POST" action="{{ route('admin.adjustments.destroy', $adjustment) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                    </td>
                </tr>
            @empty
                <tr><td colspan="4">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $adjustments->links() }}
    </div>
@endsection
