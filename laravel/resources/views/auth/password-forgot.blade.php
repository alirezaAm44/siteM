@extends('layouts.auth')
@section('title', __('admin.forgot_password'))
@section('content')
    <h1>{{ __('admin.forgot_password') }}</h1>
    <form method="POST" action="{{ route('admin.password.send') }}">
        @csrf
        <div class="field">
            <label for="email">{{ __('admin.email') }}</label>
            <input id="email" name="email" type="email" required autofocus value="{{ old('email') }}">
        </div>
        <button class="btn btn-primary" type="submit">{{ __('admin.send_reset_link') }}</button>
    </form>
    <p style="text-align:center;margin-top:14px"><a href="{{ route('admin.login') }}">{{ __('admin.login') }}</a></p>
@endsection
