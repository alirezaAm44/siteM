@extends('layouts.auth')
@section('title', __('admin.login'))
@section('content')
    <h1>{{ __('admin.login_subtitle') }}</h1>
    @if($errors->any())
        <div class="errors-box"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>
    @endif
    <form method="POST" action="{{ route('admin.login.attempt') }}">
        @csrf
        <div class="field">
            <label for="email">{{ __('admin.email') }}</label>
            <input id="email" name="email" type="email" required autofocus autocomplete="username" value="{{ old('email') }}">
        </div>
        <div class="field">
            <label for="password">{{ __('admin.password') }}</label>
            <input id="password" name="password" type="password" required autocomplete="current-password">
        </div>
        <label class="checkbox-row" style="margin-block-end:14px">
            <input type="checkbox" name="remember" value="1"> {{ __('admin.remember_me') }}
        </label>
        <button class="btn btn-primary" type="submit">{{ __('admin.login') }}</button>
    </form>
    <p style="text-align:center;margin-top:14px">
        <a href="{{ route('admin.password.forgot') }}">{{ __('admin.forgot_password') }}</a>
    </p>
@endsection
