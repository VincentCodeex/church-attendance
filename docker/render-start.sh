#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-10000}"

echo ">>> Configuring Apache to listen on port ${PORT}..."
sed -ri "s/Listen [0-9]+/Listen ${PORT}/g" /etc/apache2/ports.conf
sed -ri "s/<VirtualHost \*:[0-9]+>/<VirtualHost *:${PORT}>/g" /etc/apache2/sites-available/000-default.conf

cd /var/www/html

# Auto-populate APP_URL and APP_PUBLIC_URL from Render's built-in RENDER_EXTERNAL_URL if not explicitly set
if [ -z "${APP_URL:-}" ] && [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
    export APP_URL="${RENDER_EXTERNAL_URL}"
fi
if [ -z "${APP_PUBLIC_URL:-}" ] && [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
    export APP_PUBLIC_URL="${RENDER_EXTERNAL_URL}"
fi

# Ensure runtime storage directories exist and are owned by Apache user
mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache
chmod -R 775 storage bootstrap/cache

# Ensure storage symlink exists
php artisan storage:link --force || true

# Rebuild Laravel caches with live Render environment variables
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan config:cache
php artisan view:cache
# Route caching is optional because closure redirects exist in routes/web.php
php artisan route:cache || true

# Run database migrations automatically (works with both PostgreSQL DB_URL and MySQL DB_HOST)
if [ "${RUN_MIGRATIONS:-true}" = "true" ] && { [ -n "${DB_URL:-}" ] || [ -n "${DB_HOST:-}" ]; }; then
    echo ">>> Running database migrations (${DB_CONNECTION:-pgsql})..."
    php artisan migrate --force --no-interaction
    echo ">>> Ensuring integrated parish permissions, ministries, and appointment categories..."
    php artisan db:seed --class=IntegratedParishSeeder --force --no-interaction || true
    echo ">>> Synchronizing 4 canonical parish user roles (Super Admin, Staff, Servant, Parishioner)..."
    php artisan parish:sync-roles --trigger=render_deploy --no-interaction || true
fi

# Optionally seed initial roles/parish data ONLY when the users table is completely empty
if [ "${RUN_INITIAL_SEED:-true}" = "true" ] && { [ -n "${DB_URL:-}" ] || [ -n "${DB_HOST:-}" ]; }; then
    USER_COUNT=$(php -r "require 'vendor/autoload.php'; \$app = require 'bootstrap/app.php'; \$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\User::count();" 2>/dev/null || echo "skip")
    if [ "${USER_COUNT}" = "0" ]; then
        echo ">>> Empty database detected. Running initial RBAC, Parish, and Automation seeders..."
        php artisan db:seed --class=RbacPermissionSeeder --force --no-interaction
        php artisan db:seed --class=ParishDatabaseSeeder --force --no-interaction
        php artisan db:seed --class=AutomationSeeder --force --no-interaction
    else
        echo ">>> Database already initialized (users: ${USER_COUNT}). Skipping initial seed."
    fi
fi

# Optional embedded queue worker + cron scheduler loop for single-service Render plans
if [ "${RUN_EMBEDDED_WORKER:-true}" = "true" ]; then
    echo ">>> Starting embedded Laravel queue worker & scheduler loop..."
    (
        while true; do
            php artisan queue:work --sleep=3 --tries=3 --max-time=3600 --no-interaction >> storage/logs/worker.log 2>&1 || true
            sleep 5
        done
    ) &

    (
        while true; do
            php artisan schedule:run --no-interaction >> storage/logs/scheduler.log 2>&1 || true
            sleep 60
        done
    ) &
fi

echo ">>> Starting Apache web server on port ${PORT}..."
exec apache2-foreground
