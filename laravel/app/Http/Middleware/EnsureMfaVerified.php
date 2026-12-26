<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Users with MFA enabled must complete the second factor right after the
 * password step before touching admin surfaces.
 */
class EnsureMfaVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user !== null && $user->hasMfaEnabled()
            && $request->session()->get('mfa_verified') !== true) {
            return redirect()->route('admin.mfa.challenge');
        }
        return $next($request);
    }
}
