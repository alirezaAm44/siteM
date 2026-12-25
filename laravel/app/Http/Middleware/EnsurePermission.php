<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route-level permission guard. Usage: ->middleware('permission:donations:read')
 * Any-scope check; campaign-scoped list/detail enforcement happens in
 * controllers via PermissionService scoped queries (two-step 403/404).
 */
class EnsurePermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        [$resource, $action] = array_pad(explode(':', $permission, 2), 2, 'read');
        $user = $request->user();
        if ($user === null || !$user->canDoAnyScope($resource, $action)) {
            abort(403, 'Missing permission: '.$resource.':'.$action);
        }
        return $next($request);
    }
}
