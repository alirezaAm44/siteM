@extends('layouts.admin')
@section('title', __('admin.profile'))
@section('heading', __('admin.profile'))
@section('content')
    <div class="card">
        <form method="POST" action="{{ route('admin.profile.update') }}">
            @csrf
            <div class="form-grid">
                <div class="field">
                    <label for="display_name">{{ __('admin.display_name') }}</label>
                    <input id="display_name" name="display_name" type="text" required value="{{ old('display_name', $user->display_name) }}">
                </div>
                <div class="field">
                    <label for="locale">{{ __('admin.locale') }}</label>
                    <select id="locale" name="locale">
                        <option value="fa" {{ $user->locale === 'fa' ? 'selected' : '' }}>فارسی</option>
                        <option value="ar" {{ $user->locale === 'ar' ? 'selected' : '' }}>العربية</option>
                        <option value="en" {{ $user->locale === 'en' ? 'selected' : '' }}>English</option>
                    </select>
                </div>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
        </form>
    </div>

    <div class="card">
        <h2>{{ __('admin.mfa') }}</h2>
        @if($user->hasMfaEnabled())
            <span class="badge badge-green">{{ __('admin.mfa_enabled') }}</span>
        @else
            <span class="badge badge-gray">{{ __('admin.mfa_disabled') }}</span>
        @endif
        <p style="margin-top:10px"><a class="btn" href="{{ route('admin.mfa.setup') }}">{{ __('admin.mfa_setup') }}</a></p>
    </div>

    <div class="card">
        <h2>{{ __('admin.password') }}</h2>
        <form method="POST" action="{{ route('admin.profile.password') }}">
            @csrf
            <div class="form-grid">
                <div class="field">
                    <label for="current_password">{{ __('admin.current_password') }}</label>
                    <input id="current_password" name="current_password" type="password" required autocomplete="current-password">
                </div>
                <div class="field">
                    <label for="password">{{ __('admin.new_password') }}</label>
                    <input id="password" name="password" type="password" required autocomplete="new-password">
                </div>
                <div class="field">
                    <label for="password_confirmation">{{ __('admin.confirm_password') }}</label>
                    <input id="password_confirmation" name="password_confirmation" type="password" required autocomplete="new-password">
                </div>
            </div>
            <button class="btn btn-primary" type="submit">{{ __('admin.save') }}</button>
        </form>
    </div>
@endsection
