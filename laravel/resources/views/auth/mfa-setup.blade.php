@extends('layouts.admin')
@section('title', __('admin.mfa'))
@section('heading', __('admin.mfa'))
@section('content')
    <div class="card">
        @if(session('backup_codes'))
            <div class="alert-success">
                <strong>{{ __('admin.mfa_backup_codes_warning') }}</strong>
                <div class="backup-codes">
                    @foreach(session('backup_codes') as $code)<code>{{ $code }}</code>@endforeach
                </div>
            </div>
        @endif

        @if($mfa && $mfa->isEnabled())
            <span class="badge badge-green">{{ __('admin.mfa_enabled') }}</span>
            <p>{{ __('admin.mfa_disable') }}:</p>
            <form method="POST" action="{{ route('admin.mfa.disable') }}" data-confirm="{{ __('admin.confirm_action') }}">
                @csrf
                <div class="field">
                    <label for="code">{{ __('admin.mfa_code') }}</label>
                    <input id="code" name="code" type="text" required dir="ltr" autocomplete="one-time-code">
                </div>
                <button class="btn btn-danger" type="submit">{{ __('admin.mfa_disable') }}</button>
            </form>
        @elseif($setupSecret)
            <span class="badge badge-amber">{{ __('admin.mfa_disabled') }}</span>
            <div class="field" style="margin-top:14px">
                <label>{{ __('admin.mfa_secret_key') }}</label>
                <input type="text" readonly value="{{ $setupSecret }}" dir="ltr" onclick="this.select()">
            </div>
            <div class="field">
                <label>{{ __('admin.mfa_setup_uri') }}</label>
                <input type="text" readonly value="{{ $setupUri }}" dir="ltr" onclick="this.select()">
            </div>
            <form method="POST" action="{{ route('admin.mfa.enable') }}">
                @csrf
                <div class="field">
                    <label for="enable_code">{{ __('admin.mfa_code') }}</label>
                    <input id="enable_code" name="code" type="text" required dir="ltr" autocomplete="one-time-code">
                </div>
                <button class="btn btn-primary" type="submit">{{ __('admin.enable') }}</button>
            </form>
        @else
            <span class="badge badge-gray">{{ __('admin.mfa_disabled') }}</span>
            <p style="margin-top:12px"><a class="btn btn-primary" href="{{ route('admin.mfa.setup') }}">{{ __('admin.mfa_setup') }}</a></p>
        @endif
    </div>
@endsection
