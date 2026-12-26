@extends('layouts.admin')
@section('title', __('admin.reports'))
@section('heading', __('admin.reports'))
@section('content')
    <div class="card">
        <form method="GET" class="filter-bar">
            <div class="field"><label for="status">{{ __('admin.status') }}</label>
                <select id="status" name="status">
                    <option value="">—</option>
                    @foreach(['draft', 'pending_approval', 'approved', 'published', 'rejected'] as $s)<option value="{{ $s }}" {{ request('status') === $s ? 'selected' : '' }}>{{ $s }}</option>@endforeach
                </select>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.filter') }}</button>
        </form>
        <p><a class="btn btn-primary" href="{{ route('admin.reports.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.title') }}</th><th>{{ __('admin.campaigns') }}</th><th>{{ __('admin.period_start') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($reports as $report)
                <tr>
                    <td>{{ $report->loc('title', 'fa') }}</td>
                    <td>{{ $report->campaign?->loc('title', 'fa') ?? __('site.organization_report') }}</td>
                    <td>{{ $report->period_start }} → {{ $report->period_end }}</td>
                    <td><span class="badge {{ $report->status === 'published' ? 'badge-green' : ($report->status === 'rejected' ? 'badge-red' : 'badge-amber') }}">{{ $report->status }}</span></td>
                    <td class="actions-cell">
                        @if(in_array($report->status, ['draft', 'rejected'], true))
                            <a class="btn btn-small" href="{{ route('admin.reports.edit', $report) }}">{{ __('admin.edit') }}</a>
                            <form method="POST" action="{{ route('admin.reports.submit', $report) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.submit_for_approval') }}</button></form>
                        @endif
                        @if($report->status === 'pending_approval')
                            <form method="POST" action="{{ route('admin.reports.approve', $report) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.approve') }}</button></form>
                            <form method="POST" action="{{ route('admin.reports.reject', $report) }}">@csrf<button class="btn btn-small btn-danger" type="submit">{{ __('admin.reject') }}</button></form>
                        @endif
                        @if($report->status === 'approved')
                            <form method="POST" action="{{ route('admin.reports.publish', $report) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.publish') }}</button></form>
                        @endif
                        @if($report->status === 'draft')
                            <form method="POST" action="{{ route('admin.reports.destroy', $report) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                        @endif
                    </td>
                </tr>
            @empty
                <tr><td colspan="5">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $reports->links() }}
    </div>
@endsection
