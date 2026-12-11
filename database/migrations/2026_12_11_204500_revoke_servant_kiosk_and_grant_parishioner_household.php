<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /**
     * One-time fix for existing databases:
     * 1. Revoke 'access-kiosk-checkin' from Servant so Servants cannot read the full
     *    parishioner directory or submit kiosk check-ins like Staff.
     * 2. Ensure Parishioner has 'view-households' so 'My Household' is visible in My Account.
     */
    public function up(): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        $servant = Role::where('name', 'Servant')->where('guard_name', 'web')->first();
        if ($servant) {
            foreach (['access-kiosk-checkin', 'record-kiosk-attendance', 'record kiosk attendance', 'record-manual-attendance'] as $perm) {
                if ($servant->hasPermissionTo($perm)) {
                    $servant->revokePermissionTo($perm);
                }
            }
        }

        $parishioner = Role::where('name', 'Parishioner')->where('guard_name', 'web')->first();
        if ($parishioner) {
            if (Permission::where('name', 'view-households')->where('guard_name', 'web')->exists() && ! $parishioner->hasPermissionTo('view-households')) {
                $parishioner->givePermissionTo('view-households');
            }
            foreach (['access-kiosk-checkin', 'record-kiosk-attendance', 'record kiosk attendance', 'view attendance', 'view-ministries'] as $perm) {
                if ($parishioner->hasPermissionTo($perm)) {
                    $parishioner->revokePermissionTo($perm);
                }
            }
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }

    public function down(): void
    {
        // Non-destructive migration.
    }
};
