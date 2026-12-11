<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /**
     * One-time non-destructive alignment of the four canonical roles' baseline permissions
     * to match the role-specific sidebar reorganization. Because this runs once as a migration,
     * any future permission customizations made by the Super Admin are permanently preserved.
     */
    public function up(): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        $newPermissions = [
            ['name' => 'approve-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'view-automation', 'category' => 'Automation', 'module' => 'Automation & Email'],
            ['name' => 'manage-automation', 'category' => 'Automation', 'module' => 'Automation & Email'],
        ];

        foreach ($newPermissions as $item) {
            Permission::updateOrCreate(
                ['name' => $item['name'], 'guard_name' => 'web'],
                ['category' => $item['category'], 'module' => $item['module']]
            );
        }

        // Super Admin receives all permissions including newly added ones
        $superAdmin = Role::where('name', 'Super Admin')->where('guard_name', 'web')->first();
        if ($superAdmin) {
            $superAdmin->syncPermissions(Permission::where('guard_name', 'web')->pluck('name')->all());
        }

        // Staff: grant approve-appointments if managing appointments; keep Analytics/Admin off by default
        $staff = Role::where('name', 'Staff')->where('guard_name', 'web')->first();
        if ($staff) {
            if ($staff->hasPermissionTo('manage-appointments') && ! $staff->hasPermissionTo('approve-appointments')) {
                $staff->givePermissionTo('approve-appointments');
            }
            if ($staff->hasPermissionTo('view-analytics')) {
                $staff->revokePermissionTo('view-analytics');
            }
        }

        // Servant: focus default sidebar on My Ministry, My Attendance, Mass Schedules, Announcements, Events
        $servant = Role::where('name', 'Servant')->where('guard_name', 'web')->first();
        if ($servant) {
            foreach (['view-ministries', 'view attendance', 'view-mass-schedules', 'view-announcements', 'view-events'] as $perm) {
                if (Permission::where('name', $perm)->where('guard_name', 'web')->exists() && ! $servant->hasPermissionTo($perm)) {
                    $servant->givePermissionTo($perm);
                }
            }
            foreach (['view-appointments', 'request-appointments', 'view-households'] as $perm) {
                if ($servant->hasPermissionTo($perm)) {
                    $servant->revokePermissionTo($perm);
                }
            }
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }

    /**
     * Reverse is intentionally non-destructive so no role customizations or data are lost.
     */
    public function down(): void
    {
        // Non-destructive migration; do not strip permissions on rollback.
    }
};
