@extends('layouts.admin')
@section('title', __('admin.expenses'))
@section('heading', __('admin.expenses'))
@section('content')
    <div class="card">
        <form method="GET" class="filter-bar">
            <div class="field"><label for="status">{{ __('admin.status') }}</label>
                <select id="status" name="status">
                    <option value="">—</option>
                    @foreach(['draft', 'pending_approval', 'approved', 'rejected'] as $s)<option value="{{ $s }}" {{ request('status') === $s ? 'selected' : '' }}>{{ $s }}</option>@endforeach
                </select>
            </div>
            <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }}</label>
                <select id="campaign_id" name="campaign_id">
                    <option value="">—</option>
                    @foreach($campaigns as $campaign)<option value="{{ $campaign->id }}" {{ (string) request('campaign_id') === (string) $campaign->id ? 'selected' : '' }}>{{ $campaign->loc('title', 'fa') }}</option>@endforeach
                </select>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.filter') }}</button>
        </form>
        <p style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary" href="{{ route('admin.expenses.create') }}">{{ __('admin.add_new') }}</a>
            <a class="btn" href="{{ route('admin.expenses.export', ['status' => request('status')]) }}">{{ __('admin.export') }} XLSX</a>
        </p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.title') }}</th><th>{{ __('admin.campaigns') }}</th><th>{{ __('admin.amount') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($expenses as $expense)
                <tr>
                    <td>{{ $expense->title }}</td>
                    <td>{{ $expense->campaign?->loc('title', 'fa') }}</td>
                    <td>{{ \App\Support\Money::format((int) $expense->amount_minor, $locale, $expense->currency) }}</td>
                    <td><span class="badge {{ $expense->status === 'approved' ? 'badge-green' : ($expense->status === 'rejected' ? 'badge-red' : ($expense->status === 'pending_approval' ? 'badge-amber' : 'badge-gray')) }}">{{ $expense->status }}</span></td>
                    <td class="actions-cell">
                        @if(in_array($expense->status, ['draft', 'rejected'], true))
                            <a class="btn btn-small" href="{{ route('admin.expenses.edit', $expense) }}">{{ __('admin.edit') }}</a>
                            <form method="POST" action="{{ route('admin.expenses.submit', $expense) }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.submit_for_approval') }}</button></form>
                        @endif
                        @if($expense->status === 'pending_approval')
                            <form method="POST" action="{{ route('admin.expenses.approve', $expense) }}" data-confirm="{{ __('admin.confirm_action') }}">@csrf<button class="btn btn-small btn-primary" type="submit">{{ __('admin.approve') }}</button></form>
                            <form method="POST" action="{{ route('admin.expenses.reject', $expense) }}" style="display:flex;gap:6px">
                                @csrf
                                <input type="text" name="reason" required placeholder="{{ __('admin.rejection_reason') }}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px">
                                <button class="btn btn-small btn-danger" type="submit">{{ __('admin.reject') }}</button>
                            </form>
                        @endif
                        @if($expense->status === 'draft')
                            <form method="POST" action="{{ route('admin.expenses.destroy', $expense) }}" data-confirm="{{ __('admin.confirm_delete') }}">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button></form>
                        @endif
                    </td>
                </tr>
            @empty
                <tr><td colspan="5">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $expenses->links() }}
    </div>
@endsection
