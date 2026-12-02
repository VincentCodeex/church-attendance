<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && in_array(strtolower((string) $user->status), ['inactive', 'suspended', 'banned', 'deactivated'], true)) {
            $statusName = ucfirst(strtolower((string) $user->status));

            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'message' => "Your account is currently {$statusName}. Access to protected resources is denied. Please contact the Parish Administrator.",
                ], 403);
            }

            abort(403, "Your account is currently {$statusName}. Access to protected resources is denied. Please contact the Parish Administrator.");
        }

        return $next($request);
    }
}
