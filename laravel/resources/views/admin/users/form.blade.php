@extends('layouts.admin')
@section('title', $user->exists ? __('admin.edit') : __('admin.add_new'))
@section('heading', __('admin.users'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ $user->exists ? route('admin.users.update', $user) : route('admin.users.store') }}">
            @csrf
            <div class="form-grid">
                <div class="field">
                    <label for="display_name">{{ __('admin.display_name') }} *</label>
                    <input id="display_name" name="display_name" type="text" required value="{{ old('display_name', $user->display_name) }}">
                </div>
                <div class="field">
                    <label for="email">{{ __('admin.email') }} *</label>
                    <input id="email" name="email" type="email" required value="{{ old('email', $user->email) }}">
                </div>
                <div class="field">
                    <label for="status">{{ __('admin.status') }}</label>
                    <select id="status" name="status">
                        <option value="active" {{ old('status', $user->status) === 'active' ? 'selected' : '' }}>{{ __('admin.active') }}</option>
                        <option value="disabled" {{ old('status', $user->status) === 'disabled' ? 'selected' : '' }}>{{ __('admin.disabled') }}</option>
                    </select>
                </div>
                <div class="field">
                    <label for="locale">{{ __('admin.locale') }}</label>
                    <select id="locale" name="locale">
                        <option value="fa" {{ old('locale', $user->locale) === 'fa' ? 'selected' : '' }}>فارسی</option>
                        <option value="ar" {{ old('locale', $user->locale) === 'ar' ? 'selected' : '' }}>العربية</option>
                        <option value="en" {{ old('locale', $user->locale) === 'en' ? 'selected' : '' }}>English</option>
                    </select>
                </div>
                <div class="field">
                    <label for="password">{{ __('admin.password') }}{{ $user->exists ? '' : ' *' }}</label>
                    <input id="password" name="password" type="password" autocomplete="new-password">
                </div>
                <div class="field">
                    <label for="password_confirmation">{{ __('admin.confirm_password') }}</label>
                    <input id="password_confirmation" name="password_confirmation" type="password" autocomplete="new-password">
                </div>
            </div>
            <label class="checkbox-row" style="margin-block-end:14px">
                <input type="checkbox" name="is_super_admin" value="1" {{ old('is_super_admin', $user->is_super_admin) ? 'checked' : '' }}>
                {{ __('admin.role_super_admin') }}
            </label>
            <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
            <a class="btn" href="{{ route('admin.users.index') }}">{{ __('admin.cancel') }}</a>
        </form>
    </div>

    @if($user->exists && auth()->user()->canDo('users', 'manage_permissions', 'global'))
    <div class="card">
        <h2>{{ __('admin.permissions') }}</h2>
        <form method="POST" action="{{ route('admin.users.grants', $user) }}">
            @csrf
            <div class="field">
                <label for="grant-preset">{{ __('admin.apply_preset') }}</label>
                <select id="grant-preset">
                    <option value="">—</option>
                    @foreach($presets as $name => $perms)
                        <option value="{{ $name }}">{{ $name }}</option>
                    @endforeach
                </select>
                <script type="application/json" id="grant-presets-data">{!! json_encode($presets) !!}</script>
            </div>

            {{-- grant row template (cloned by admin.js) --}}
            <template data-grant-template>
                <div class="grant-row">
                    <div><label>{{ __('admin.grant_resource') }}</label>
                        <select name="grants[][resource]" data-grant-resource>
                            @foreach($catalog as $resource => $actions)
                                <option value="{{ $resource }}">{{ $resource }}</option>
                            @endforeach
                        </select>
                    </div>
                    <div><label>{{ __('admin.grant_action') }}</label>
                        <select name="grants[][action]" data-grant-action>
                            @foreach(array_unique(array_merge(...array_values($catalog))) as $action)
                                <option value="{{ $action }}">{{ $action }}</option>
                            @endforeach
                        </select>
                    </div>
                    <div><label>{{ __('admin.grant_scope') }}</label>
                        <select name="grants[][scope_type]">
                            <option value="global">{{ __('admin.scope_global') }}</option>
                            <option value="campaign">{{ __('admin.scope_campaign') }}</option>
                            <option value="series">{{ __('admin.scope_series') }}</option>
                            <option value="category">{{ __('admin.scope_category') }}</option>
                        </select>
                    </div>
                    <div><label>{{ __('admin.grant_scope_id') }}</label>
                        <input type="number" name="grants[][scope_id]" min="1">
                    </div>
                    <button type="button" class="btn btn-small btn-danger" data-grant-remove>✕</button>
                </div>
            </template>

            <div id="grants-rows">
                @foreach($user->permissionGrants as $grant)
                    <div class="grant-row">
                        <div><label>{{ __('admin.grant_resource') }}</label>
                            <select name="grants[][resource]" data-grant-resource>
                                @foreach($catalog as $resource => $actions)
                                    <option value="{{ $resource }}" {{ $grant->resource === $resource ? 'selected' : '' }}>{{ $resource }}</option>
                                @endforeach
                            </select>
                        </div>
                        <div><label>{{ __('admin.grant_action') }}</label>
                            <select name="grants[][action]" data-grant-action>
                                @foreach($catalog[$grant->resource] ?? [] as $action)
                                    <option value="{{ $action }}" {{ $grant->action === $action ? 'selected' : '' }}>{{ $action }}</option>
                                @endforeach
                            </select>
                        </div>
                        <div><label>{{ __('admin.grant_scope') }}</label>
                            <select name="grants[][scope_type]">
                                <option value="global" {{ $grant->scope_type === 'global' ? 'selected' : '' }}>{{ __('admin.scope_global') }}</option>
                                <option value="campaign" {{ $grant->scope_type === 'campaign' ? 'selected' : '' }}>{{ __('admin.scope_campaign') }}</option>
                                <option value="series" {{ $grant->scope_type === 'series' ? 'selected' : '' }}>{{ __('admin.scope_series') }}</option>
                                <option value="category" {{ $grant->scope_type === 'category' ? 'selected' : '' }}>{{ __('admin.scope_category') }}</option>
                            </select>
                        </div>
                        <div><label>{{ __('admin.grant_scope_id') }}</label>
                            <input type="number" name="grants[][scope_id]" min="1" value="{{ $grant->scope_id }}">
                        </div>
                        <button type="button" class="btn btn-small btn-danger" data-grant-remove>✕</button>
                    </div>
                @endforeach
            </div>
            <p><button type="button" class="btn btn-small" id="grant-add">{{ __('admin.add_grant') }}</button></p>
            <button class="btn btn-primary" type="submit">{{ __('admin.permissions') }} — {{ __('admin.save') }}</button>
        </form>
    </div>
    @endif
@endsection
