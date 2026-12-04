<?php

namespace App\Providers;

use App\Mail\Transports\BrevoApiTransport;
use App\Mail\Transports\GoogleScriptMailTransport;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();

        if (
            app()->isProduction()
            || request()->header('X-Forwarded-Proto') === 'https'
            || str_contains(request()->getHost(), 'ngrok')
            || str_contains(request()->getHost(), 'onrender.com')
        ) {
            URL::forceScheme('https');
        }

        Gate::before(function ($user, $ability) {
            return ($user && ($user->hasRole(['super_admin', 'Super Admin']) || $user->role === 'super_admin')) ? true : null;
        });

        Mail::extend('brevo', function (array $config = []) {
            return new BrevoApiTransport((string) ($config['key'] ?? config('services.brevo.key', '')));
        });

        Mail::extend('google_script', function (array $config = []) {
            return new GoogleScriptMailTransport(
                (string) ($config['url'] ?? config('services.google_script.url', '')),
                (string) ($config['token'] ?? config('services.google_script.token', ''))
            );
        });
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
