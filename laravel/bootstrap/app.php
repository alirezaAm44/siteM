<?php

use App\Http\Middleware\EnsureMfaVerified;
use App\Http\Middleware\EnsurePermission;
use App\Http\Middleware\IdleSessionTimeout;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\SetLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->alias([
            'permission' => EnsurePermission::class,
            'mfa' => EnsureMfaVerified::class,
            'set-locale' => SetLocale::class,
        ]);
        $middleware->web(append: [
            SecurityHeaders::class,
            SetLocale::class,
            IdleSessionTimeout::class,
        ]);
        $middleware->redirectGuestsTo(fn (Request $request) => '/admin/login');
        $middleware->redirectUsersTo('/admin');
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Branded error pages are picked up automatically from
        // resources/views/errors/{404,403,500}.blade.php for web requests.
    })
    ->create();
