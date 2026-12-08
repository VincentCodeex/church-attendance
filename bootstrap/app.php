<?php

use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\PreventBackHistoryCaching;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Spatie\Permission\Exceptions\UnauthorizedException;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Spatie\Permission\Middleware\RoleOrPermissionMiddleware;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: '*');

        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->validateCsrfTokens(except: [
            'api/*',
        ]);

        $middleware->web(append: [
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->alias([
            'role' => RoleMiddleware::class,
            'permission' => PermissionMiddleware::class,
            'role_or_permission' => RoleOrPermissionMiddleware::class,
            'active' => EnsureUserIsActive::class,
            'no_cache' => PreventBackHistoryCaching::class,
        ]);

        $middleware->redirectGuestsTo(function (Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                session()->flash('security_notice', 'Access Denied: Protected routes require an active authenticated session. Please sign in to continue.');
            }

            return route('login');
        });
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $renderForbidden = function (Request $request, string $message, ?array $roles = null, ?array $permissions = null, ?Throwable $e = null) {
            $user = $request->user();
            $userRole = $user ? ($user->role ?? 'Authenticated User') : 'Guest';

            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'message' => $message,
                    'user_role' => $userRole,
                    'required_roles' => $roles,
                    'required_permissions' => $permissions,
                ], 403);
            }

            if ($request->header('X-Inertia')) {
                return Inertia::render('errors/403', [
                    'message' => $message,
                    'userRole' => $userRole,
                    'requiredRoles' => $roles,
                    'requiredPermissions' => $permissions,
                ])->toResponse($request)->setStatusCode(403);
            }

            return response()->view('errors.403', [
                'exception' => $e,
                'message' => $message,
                'userRole' => $userRole,
                'requiredRoles' => $roles,
                'requiredPermissions' => $permissions,
            ], 403);
        };

        $exceptions->render(function (UnauthorizedException $e, Request $request) use ($renderForbidden) {
            $reqRoles = $e->getRequiredRoles();
            $reqPerms = $e->getRequiredPermissions();
            $details = ! empty($reqRoles) ? 'Role required: '.implode(', ', $reqRoles) : 'Permission required: '.implode(', ', $reqPerms);
            $message = 'Unauthorized Access: Your account does not possess the required privileges to view this portal. ('.$details.').';

            return $renderForbidden($request, $message, $reqRoles, $reqPerms, $e);
        });

        $exceptions->render(function (AuthorizationException $e, Request $request) use ($renderForbidden) {
            $message = $e->getMessage() ?: 'Unauthorized Access: You are not authorized to access this protected parish resource.';

            return $renderForbidden($request, $message, null, null, $e);
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) use ($renderForbidden) {
            if ($e->getStatusCode() === 403) {
                $message = $e->getMessage() ?: 'Unauthorized Access: Access to this protected zone is restricted.';

                return $renderForbidden($request, $message, null, null, $e);
            }
        });
    })->create();
