@extends('layouts.auth')
@section('title', __('admin.reset_password'))
@section('content')
    <h1>{{ __('admin.reset_password') }}</h1>
    @if($errors->any())
        <div class="errors-box"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>
    @endif
    <form method="POST" action="{{ route('admin.password.reset') }}">
        @csrf
        <input type="hidden" name="token" value="{{ $token }}">
        <div class="field">
            <label for="email">{{ __('admin.email') }}</label>
            <input id="email" name="email" type="email" required value="{{ $email }}">
        </div>
        <div class="field">
            <label for="password">{{ __('admin.new_password') }}</label>
            <input id="password" name="password" type="password" required autocomplete="new-password">
        </div>
        <div class="field">
            <label for="password_confirmation">{{ __('admin.confirm_password') }}</label>
            <input id="password_confirmation" name="password_confirmation" type="password" required autocomplete="new-password">
        </div>
        <button class="btn btn-primary" type="submit">{{ __('admin.reset_password') }}</button>
    </form>
@endsection
