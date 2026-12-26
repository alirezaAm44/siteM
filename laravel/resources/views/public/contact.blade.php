@extends('layouts.public')
@section('title', __('site.contact_title'))
@section('content')
<section class="container" style="padding-block:32px 48px">
    <div class="article-wrap">
        <h1>{{ __('site.contact_title') }}</h1>
        <p>{{ __('site.contact_intro') }}</p>
        @if(session('status'))
            <div class="ok-box alert-success">{{ session('status') }}</div>
        @endif
        @if($errors->any())
            <div class="errors-box"><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>
        @endif
        <form method="POST" action="/{{ $locale }}/contact" class="contact-form">
            @csrf
            <div class="honeypot" aria-hidden="true">
                <label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
            </div>
            <div class="form-grid">
                <div class="field">
                    <label for="name">{{ __('site.your_name') }} *</label>
                    <input id="name" name="name" type="text" required maxlength="120" value="{{ old('name') }}">
                </div>
                <div class="field">
                    <label for="email">{{ __('site.your_email') }} *</label>
                    <input id="email" name="email" type="email" required maxlength="255" value="{{ old('email') }}">
                </div>
            </div>
            <div class="form-grid">
                <div class="field">
                    <label for="phone">{{ __('site.your_phone') }}</label>
                    <input id="phone" name="phone" type="tel" maxlength="30" value="{{ old('phone') }}">
                </div>
                <div class="field">
                    <label for="subject">{{ __('site.subject') }}</label>
                    <input id="subject" name="subject" type="text" maxlength="200" value="{{ old('subject') }}">
                </div>
            </div>
            <div class="field">
                <label for="message">{{ __('site.message') }} *</label>
                <textarea id="message" name="message" rows="6" required minlength="10" maxlength="5000">{{ old('message') }}</textarea>
            </div>
            <button class="btn-donate" type="submit" style="border:0;cursor:pointer">{{ __('site.send_message') }}</button>
        </form>
    </div>
</section>
@endsection
