@extends('layouts.admin')
@section('title', __('admin.dashboard'))
@section('heading', __('admin.dashboard'))
@section('content')
    <div class="kpi-grid">
        <div class="kpi"><div class="kpi-num">{{ $campaignsCount }}</div><div>{{ __('admin.kpi_campaigns') }}</div></div>
        <div class="kpi"><div class="kpi-num">{{ $publishedCount }}</div><div>{{ __('admin.kpi_published') }}</div></div>
        <div class="kpi"><div class="kpi-num">{{ \App\Support\Money::compact($donationsMinor, $locale) }}</div><div>{{ __('admin.kpi_donations') }}</div></div>
        <div class="kpi"><div class="kpi-num">{{ $pendingExpenses }}</div><div>{{ __('admin.kpi_pending_expenses') }}</div></div>
        <div class="kpi"><div class="kpi-num">{{ $unreadContacts }}</div><div>{{ __('admin.unread_messages') }}</div></div>
    </div>

    <div class="card">
        <h2>{{ __('admin.recent_activity') }}</h2>
        <div class="table-wrap">
            <table class="data-table">
                <thead><tr><th>{{ __('admin.actions') }}</th><th>{{ __('admin.email') }}</th><th>{{ __('site.published_at') }}</th></tr></thead>
                <tbody>
                @forelse($recentAudit as $log)
                    <tr>
                        <td dir="ltr" style="text-align:left">{{ $log->action }}</td>
                        <td>{{ $log->actor_email ?? '—' }}</td>
                        <td>{{ $log->created_at }}</td>
                    </tr>
                @empty
                    <tr><td colspan="3">{{ __('admin.no_records') }}</td></tr>
                @endforelse
                </tbody>
            </table>
        </div>
    </div>
@endsection
