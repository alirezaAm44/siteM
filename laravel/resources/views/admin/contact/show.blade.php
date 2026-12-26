@extends('layouts.admin')
@section('title', __('admin.contact_inbox'))
@section('heading', __('admin.contact_inbox'))
@section('content')
    <div class="card">
        <div class="table-wrap"><table class="data-table"><tbody>
            <tr><th>{{ __('admin.name') }}</th><td>{{ $message->name }}</td></tr>
            <tr><th>{{ __('admin.email') }}</th><td><a href="mailto:{{ $message->email }}">{{ $message->email }}</a></td></tr>
            @if($message->phone)<tr><th>{{ __('site.your_phone') }}</th><td dir="ltr">{{ $message->phone }}</td></tr>@endif
            <tr><th>{{ __('site.subject') }}</th><td>{{ $message->subject }}</td></tr>
            <tr><th>{{ __('site.published_at') }}</th><td>{{ $message->created_at }}</td></tr>
            <tr><th>{{ __('site.message') }}</th><td style="white-space:pre-wrap">{{ $message->message }}</td></tr>
        </tbody></table></div>
        <p style="margin-top:14px"><a class="btn" href="{{ route('admin.contact.index') }}">{{ __('admin.back_to_list') }}</a></p>
    </div>
@endsection
