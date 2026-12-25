<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Idle session expiry: 8 hours without activity forces re-login
 * (parity with the original SESSION_IDLE_TTL_MS). Absolute expiry is
 * enforced by Laravel's session lifetime (12h, SESSION_LIFETIME=720).
 */
class IdleSessionTimeout
{
    private const IDLE_SECONDS = 8 * 3600;

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()) {
            $last = $request->session()->get('last_activity_at');
            $now = now()->timestamp;
            if (is_int($last) && ($now - $last) > self::IDLE_SECONDS) {
                Auth::logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
                return redirect()->route('admin.login')
                    ->withErrors(['email' => 'Your session expired due to inactivity. Please sign in again.']);
            }
            $request->session()->put('last_activity_at', $now);
        }
        return $next($request);
    }
}
