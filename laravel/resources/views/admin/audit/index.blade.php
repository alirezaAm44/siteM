@extends('layouts.admin')
@section('title', __('admin.audit'))
@section('heading', __('admin.audit'))
@section('content')
    <div class="card">
        <form method="GET" class="filter-bar">
            <div class="field"><label for="action">{{ __('admin.actions') }}</label><input id="action" name="action" type="text" dir="ltr" value="{{ $filters['action'] ?? '' }}" placeholder="donation.…, expense.…"></div>
            <div class="field"><label for="actor_email">{{ __('admin.email') }}</label><input id="actor_email" name="actor_email" type="text" dir="ltr" value="{{ $filters['actor_email'] ?? '' }}"></div>
            <div class="field"><label for="campaign_id">Campaign ID</label><input id="campaign_id" name="campaign_id" type="number" min="1" value="{{ $filters['campaign_id'] ?? '' }}"></div>
            <div class="field"><label for="from">{{ __('admin.period_start') }}</label><input id="from" name="from" type="date" value="{{ $filters['from'] ?? '' }}"></div>
            <div class="field"><label for="to">{{ __('admin.period_end') }}</label><input id="to" name="to" type="date" value="{{ $filters['to'] ?? '' }}"></div>
            <button class="btn btn-primary" type="submit">{{ __('admin.filter') }}</button>
            <a class="btn" href="{{ route('admin.audit.export', $filters) }}">{{ __('admin.export') }} XLSX</a>
        </form>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>ID</th><th>{{ __('site.published_at') }}</th><th>{{ __('admin.email') }}</th><th>{{ __('admin.actions') }}</th><th>Entity</th><th>IP</th></tr></thead>
            <tbody>
            @forelse($logs as $log)
                <tr>
                    <td>{{ $log->id }}</td><td>{{ $log->created_at }}</td><td>{{ $log->actor_email ?? '—' }}</td>
                    <td dir="ltr">{{ $log->action }}</td>
                    <td dir="ltr">{{ $log->entity_type }}#{{ $log->entity_id }}</td>
                    <td dir="ltr">{{ $log->ip_address }}</td>
                </tr>
            @empty
                <tr><td colspan="6">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $logs->links() }}
    </div>
@endsection
