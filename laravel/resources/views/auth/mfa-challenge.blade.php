@extends('layouts.auth')
@section('title', __('admin.mfa_challenge_title'))
@section('content')
    <h1>{{ __('admin.mfa_challenge_title') }}</h1>
    @if($errors->any())
        <div class="errors-box"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>
    @endif
    <form method="POST" action="{{ route('admin.mfa.verify') }}">
        @csrf
        <div class="field">
            <label for="code">{{ __('admin.mfa_code') }}</label>
            <input id="code" name="code" type="text" required autofocus autocomplete="one-time-code" dir="ltr" style="text-align:center;font-size:1.2rem;letter-spacing:.2em">
        </div>
        <p class="hint">{{ __('admin.mfa_backup_code') }}</p>
        <button class="btn btn-primary" type="submit">{{ __('admin.mfa_verify') }}</button>
    </form>
    <form method="POST" action="{{ route('admin.logout') }}" style="text-align:center;margin-top:16px">
        @csrf
        <button class="btn btn-ghost" type="submit">{{ __('admin.logout') }}</button>
    </form>
@endsection
