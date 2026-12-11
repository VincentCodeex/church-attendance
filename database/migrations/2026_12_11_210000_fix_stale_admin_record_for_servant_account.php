<?php

use App\Models\Admin;
use App\Models\User;
use App\Services\RoleSynchronizationService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /**
     * One-time fix for stale Admin table records that caused reassigned Servants/Parishioners
     * (including vincentanthony.delacruz8@gmail.com) to be silently re-promoted back to Staff on login.
     */
    public function up(): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        // 1. Remove stale Parish Staff admin row for Vincent Anthony P. Dela Cruz (Altar Server / Servant)
        Admin::where('id', '!=', 'admin-1')
            ->where(function ($q) {
                $q->where('id', 'admin-1793339637-21')
                    ->orWhereRaw('LOWER(email) = ?', ['vincentanthony.delacruz8@gmail.com']);
            })
            ->delete();

        $vincent = User::whereRaw('LOWER(email) = ?', ['vincentanthony.delacruz8@gmail.com'])->first();
        if ($vincent && ! $vincent->isSuperAdmin()) {
            $vincent->update([
                'admin_id' => null,
                'role' => 'servant',
            ]);
            app(RoleSynchronizationService::class)->syncUserRole($vincent, 'fix_stale_admin_record');
        }

        // 2. Remove any other orphaned non-protected Admin rows belonging to users whose role is already servant/parishioner
        $nonOfficeEmails = User::whereIn('role', ['servant', 'parishioner'])
            ->whereNull('admin_id')
            ->pluck('email')
            ->map(fn ($e) => strtolower(trim((string) $e)))
            ->filter()
            ->values()
            ->all();

        if (! empty($nonOfficeEmails)) {
            Admin::where('id', '!=', 'admin-1')
                ->whereIn(DB::raw('LOWER(email)'), $nonOfficeEmails)
                ->delete();
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }

    public function down(): void
    {
        // Non-destructive migration.
    }
};
