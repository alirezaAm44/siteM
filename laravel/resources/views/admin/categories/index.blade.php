@extends('layouts.admin')
@section('title', __('admin.categories'))
@section('heading', __('admin.categories'))
@section('content')
    <div class="card">
        <p><a class="btn btn-primary" href="{{ route('admin.categories.create') }}">{{ __('admin.add_new') }}</a></p>
        <div class="table-wrap"><table class="data-table">
            <thead><tr><th>{{ __('admin.slug') }}</th><th>FA</th><th>EN</th><th>AR</th><th>{{ __('admin.sort_order') }}</th><th>{{ __('admin.status') }}</th><th>{{ __('admin.actions') }}</th></tr></thead>
            <tbody>
            @forelse($categories as $category)
                <tr>
                    <td dir="ltr">{{ $category->slug }}</td><td>{{ $category->name_fa }}</td><td>{{ $category->name_en }}</td><td>{{ $category->name_ar }}</td><td>{{ $category->sort_order }}</td>
                    <td><span class="badge {{ $category->is_active ? 'badge-green' : 'badge-gray' }}">{{ $category->is_active ? __('admin.active') : __('admin.disabled') }}</span></td>
                    <td class="actions-cell">
                        <a class="btn btn-small" href="{{ route('admin.categories.edit', $category) }}">{{ __('admin.edit') }}</a>
                        <form method="POST" action="{{ route('admin.categories.destroy', $category) }}" data-confirm="{{ __('admin.confirm_delete') }}">
                            @csrf @method('DELETE')
                            <button class="btn btn-small btn-danger" type="submit">{{ __('admin.delete') }}</button>
                        </form>
                    </td>
                </tr>
            @empty
                <tr><td colspan="7">{{ __('admin.no_records') }}</td></tr>
            @endforelse
            </tbody>
        </table></div>
    </div>
@endsection
