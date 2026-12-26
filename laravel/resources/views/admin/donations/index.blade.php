@extends('layouts.admin')
@section('title', __('admin.donations'))
@section('heading', __('admin.donations'))
@section('content')
    <div class="card">
        <form method="GET" class="filter-bar">
            <div class="field"><label for="q">{{ __('admin.search') }}</label><input id="q" name="q" type="search" value="{{ $filters['q'] ?? '' }}"></div>
            <div class="field"><label for="campaign_id">{{ __('admin.campaigns') }}</label>
                <select id="campaign_id" name="campaign_id">
                    <option value="">—</option>
                    @foreach($campaigns as $campaign)
                        <option value="{{ $campaign->id }}" {{ (string) ($filters['campaign_id'] ?? '') === (string) $campaign->id ? 'selected' : '' }}>{{ $campaign->loc('title', 'fa') }}</option>
                    @endforeach
                </select>
            </div>
            <div class="field"><label for="status">{{ __('admin.status') }}</label>
                <select id="status" name="status">
                    <option value="">—</option>
                    @foreach(['pending', 'successful', 'failed'] as $s)<option value="{{ $s }}" {{ ($filters['status'] ?? '') === $s ? 'selected' : '' }}>{{ $s }}</option>@endforeach
                </select>
            </div>
            <div class="field"><label for="method">{{ __('admin.method') }}</label>
                <select id="method" name="method">
                    <option value="">—</option>
                    <option value="manual" {{ ($filters['method'] ?? '') === 'manual' ? 'selected' : '' }}>{{ __('admin.method_manual') }}</option>
                    <option value="gateway" {{ ($filters['method'] ?? '') === 'gateway' ? 'selected' : '' }}>{{ __('admin.method_gateway') }}</option>
                </select>
            </div>
            <div class="field"><label for="from">{{ __('admin.period_start') }}</label><input id="from" name="from" type="date" value="{{ $filters['from'] ?? '' }}"></div>
            <div class="field"><label for="to">{{ __('admin.period_end') }}</label><input id="to" name="to" type="date" value="{{ $filters['to'] ?? '' }}"></div>
            <button class="btn btn-primary" type="submit">{{ __('admin.filter') }}</button>
        </form>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-block-end:14px">
            <a class="btn btn-primary" href="{{ route('admin.donations.manual') }}">{{ __('admin.record_manual_donation') }}</a>
            <a class="btn" href="{{ route('admin.donations.export', array_merge($filters, ['format' => 'csv'])) }}">{{ __('admin.export') }} CSV</a>
            <a class="btn" href="{{ route('admin.donations.export', array_merge($filters, ['format' => 'xlsx'])) }}">{{ __('admin.export') }} XLSX</a>
            <a class="btn" href="{{ route('admin.donations.export', array_merge($filters, ['format' => 'pdf'])) }}">{{ __('admin.export') }} PDF</a>
        </div>

        @unless($canSensitive)
            <p class="hint">{{ __('admin.sensitive_hidden') }}</p>
        @endunless

        <form method="POST" action="{{ route('admin.saved-filters.store') }}" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-block-end:14px">
            @csrf
            <input type="hidden" name="module" value="donations">
            @foreach($filters as $key => $value)
                @if($value !== null && $value !== '')
                    <input type="hidden" name="filters[{{ $key }}]" value="{{ $value }}">
                @endif
            @endforeach
            <div class="field" style="margin:0"><label for="filter_name">{{ __('admin.saved_filters') }}</label><input id="filter_name" name="name" type="text" required placeholder="{{ __('admin.filter_name') }}"></div>
            <button class="btn btn-small" type="submit">{{ __('admin.save_current_filter') }}</button>
        </form>
        @php $saved = auth()->user()->savedFilters()->where('module', 'donations')->get(); @endphp
        @foreach($saved as $filter)
            <a class="btn btn-small" href="{{ route('admin.donations.index', $filter->filters) }}">{{ $filter->name }}</a>
            <form method="POST" action="{{ route('admin.saved-filters.destroy', $filter) }}" class="inline-form">@csrf @method('DELETE')<button class="btn btn-small btn-danger" type="submit">✕</button></form>
        @endforeach

        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.reference') }}</th><th>{{ __('admin.campaigns') }}</th><th>{{ __('admin.donor_name') }}</th>@if($canSensitive)<th>{{ __('admin.donor_phone') }}</th>@endif<th>{{ __('admin.amount') }}</th><th>{{ __('admin.method') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('site.published_at') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($donations as $donation)
                <tr>
                    <td dir="ltr">{{ $donation->reference_code }}</td>
                    <td>{{ $donation->campaign?->loc('title', 'fa') }}</td>
                    <td>{{ $donation->is_anonymous ? __('admin.anonymous') : $donation->donor_name }}</td>
                    @if($canSensitive)<td dir="ltr">{{ $donation->donor_phone }}</td>@endif
                    <td>{{ \App\Support\Money::format((int) $donation->amount_minor, $locale, $donation->currency) }}</td>
                    <td>{{ $donation->method }}</td>
                    <td><span class="badge {{ $donation->status === 'successful' ? 'badge-green' : ($donation->status === 'failed' ? 'badge-red' : 'badge-amber') }}">{{ $donation->status }}</span></td>
                    <td>{{ $donation->created_at }}</td>
                    <td><a class="btn btn-small" href="{{ route('admin.donations.show', $donation) }}">{{ __('admin.title') === 'Title' ? 'View' : __('admin.title') }}</a></td>
                </tr>
            @empty
                <tr><td colspan="9">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
        {{ $donations->links() }}
    </div>
@endsection
