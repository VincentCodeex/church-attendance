<?php

namespace Database\Seeders;

use App\Models\ActivityLog;
use App\Models\Admin;
use App\Models\Notification;
use App\Models\Parishioner;
use App\Models\User;
use App\Services\RoleSynchronizationService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

class RbacPermissionSeeder extends Seeder
{
    public function run(): void
    {
        // Reset cached roles and permissions
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        // All 51 official permissions across all modules
        $permissionsData = [
            // 1-2: Dashboard Module
            ['name' => 'view-dashboard', 'category' => 'Dashboard', 'module' => 'Dashboard'],
            ['name' => 'view super admin dashboard', 'category' => 'Dashboard', 'module' => 'Super Admin Portal'],
            ['name' => 'view admin dashboard', 'category' => 'Dashboard', 'module' => 'Admin Portal'],
            ['name' => 'view staff dashboard', 'category' => 'Dashboard', 'module' => 'Staff Portal'],
            ['name' => 'view user dashboard', 'category' => 'Dashboard', 'module' => 'Parishioner Portal'],
            ['name' => 'manage-liturgical-season', 'category' => 'Dashboard', 'module' => 'Liturgical Season'],

            // 3-6: Attendance Module
            ['name' => 'access-kiosk-checkin', 'category' => 'Attendance', 'module' => 'Sanctuary Kiosk'],
            ['name' => 'record-kiosk-attendance', 'category' => 'Attendance', 'module' => 'Sanctuary Kiosk'],
            ['name' => 'record-manual-attendance', 'category' => 'Attendance', 'module' => 'Attendance Records'],
            ['name' => 'delete-attendance', 'category' => 'Attendance', 'module' => 'Attendance Records'],

            // 7-13: Mass Celebrations Module
            ['name' => 'view-mass-schedules', 'category' => 'Masses', 'module' => 'Mass Celebrations'],
            ['name' => 'create-mass', 'category' => 'Masses', 'module' => 'Mass Celebrations'],
            ['name' => 'edit-mass', 'category' => 'Masses', 'module' => 'Mass Celebrations'],
            ['name' => 'assign-ministry-slots', 'category' => 'Masses', 'module' => 'Ministry Slots'],
            ['name' => 'complete-mass', 'category' => 'Masses', 'module' => 'Mass Celebrations'],
            ['name' => 'reopen-mass', 'category' => 'Masses', 'module' => 'Mass Celebrations'],
            ['name' => 'delete-mass', 'category' => 'Masses', 'module' => 'Mass Celebrations'],

            // 14-18: Parishioners Database Module
            ['name' => 'view-parishioners-database', 'category' => 'Parishioners', 'module' => 'Parishioners Roster'],
            ['name' => 'create-parishioner', 'category' => 'Parishioners', 'module' => 'Parishioners Roster'],
            ['name' => 'edit-parishioner', 'category' => 'Parishioners', 'module' => 'Parishioners Roster'],
            ['name' => 'delete-parishioner', 'category' => 'Parishioners', 'module' => 'Parishioners Roster'],
            ['name' => 'print-parishioner-pass', 'category' => 'Parishioners', 'module' => 'Sanctuary Pass'],

            // 19-20: Reports & Pastoral Bulletin
            ['name' => 'view-pastoral-reports', 'category' => 'Reports', 'module' => 'Pastoral Bulletin'],
            ['name' => 'export-reports', 'category' => 'Reports', 'module' => 'Pastoral Bulletin'],

            // 21-26: Access Control & Roles
            ['name' => 'view-roles', 'category' => 'Access Control', 'module' => 'Role Matrix'],
            ['name' => 'manage-roles', 'category' => 'Access Control', 'module' => 'Role Matrix'],
            ['name' => 'view-permissions', 'category' => 'Access Control', 'module' => 'Permissions Matrix'],
            ['name' => 'manage-permissions', 'category' => 'Access Control', 'module' => 'Permissions Matrix'],
            ['name' => 'manage-user-access', 'category' => 'Access Control', 'module' => 'User Role Assignment'],
            ['name' => 'assign-roles', 'category' => 'Access Control', 'module' => 'User Role Assignment'],

            // 27: System Settings Maintenance
            ['name' => 'reset-system-database', 'category' => 'Settings', 'module' => 'System Maintenance'],

            // 28-33: Member Management (Spaced set)
            ['name' => 'view members', 'category' => 'Members', 'module' => 'Member Management'],
            ['name' => 'create members', 'category' => 'Members', 'module' => 'Member Management'],
            ['name' => 'edit members', 'category' => 'Members', 'module' => 'Member Management'],
            ['name' => 'delete members', 'category' => 'Members', 'module' => 'Member Management'],
            ['name' => 'archive members', 'category' => 'Members', 'module' => 'Member Management'],
            ['name' => 'restore members', 'category' => 'Members', 'module' => 'Member Management'],

            // 34-39: Attendance Module (Spaced set)
            ['name' => 'view attendance', 'category' => 'Attendance', 'module' => 'Attendance Module'],
            ['name' => 'create attendance', 'category' => 'Attendance', 'module' => 'Attendance Module'],
            ['name' => 'edit attendance', 'category' => 'Attendance', 'module' => 'Attendance Module'],
            ['name' => 'delete attendance', 'category' => 'Attendance', 'module' => 'Attendance Module'],
            ['name' => 'mark absent excused', 'category' => 'Attendance', 'module' => 'Attendance Module'],
            ['name' => 'record kiosk attendance', 'category' => 'Attendance', 'module' => 'Sanctuary Kiosk'],

            // 40-43: Schedules (Spaced set)
            ['name' => 'manage mass schedules', 'category' => 'Schedules', 'module' => 'Mass Celebrations'],
            ['name' => 'view mass schedules', 'category' => 'Schedules', 'module' => 'Mass Celebrations'],
            ['name' => 'assign ministry slots', 'category' => 'Schedules', 'module' => 'Ministry Assignments'],
            ['name' => 'complete mass', 'category' => 'Schedules', 'module' => 'Mass Celebrations'],

            // 44-45: Reports (Spaced set)
            ['name' => 'view reports', 'category' => 'Reports', 'module' => 'Pastoral Reports'],
            ['name' => 'export reports', 'category' => 'Reports', 'module' => 'Excel & PDF Export'],

            // 46-51: Administration, Audit & Notifications
            ['name' => 'manage users', 'category' => 'Administration', 'module' => 'User Management'],
            ['name' => 'view activity logs', 'category' => 'Administration', 'module' => 'Audit & Security'],
            ['name' => 'manage roles', 'category' => 'Administration', 'module' => 'Role Matrix'],
            ['name' => 'manage permissions', 'category' => 'Administration', 'module' => 'Permissions Matrix'],
            ['name' => 'manage settings', 'category' => 'Settings', 'module' => 'System Settings'],
            ['name' => 'view notifications', 'category' => 'Notifications', 'module' => 'Notification Center'],

            // Integrated Parish Management Module Permissions
            ['name' => 'view-households', 'category' => 'Households', 'module' => 'Household Management'],
            ['name' => 'manage-households', 'category' => 'Households', 'module' => 'Household Management'],
            ['name' => 'view-announcements', 'category' => 'Announcements', 'module' => 'Announcement Center'],
            ['name' => 'manage-announcements', 'category' => 'Announcements', 'module' => 'Announcement Center'],
            ['name' => 'view-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'request-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'approve-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'manage-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'view-events', 'category' => 'Events', 'module' => 'Parish Events & Calendar'],
            ['name' => 'manage-events', 'category' => 'Events', 'module' => 'Parish Events & Calendar'],
            ['name' => 'view-ministries', 'category' => 'Ministries', 'module' => 'Ministry Management'],
            ['name' => 'manage-ministries', 'category' => 'Ministries', 'module' => 'Ministry Management'],
            ['name' => 'view-analytics', 'category' => 'Analytics', 'module' => 'Parish Reports & Analytics'],
            ['name' => 'view-automation', 'category' => 'Administration', 'module' => 'Automation & Email'],
            ['name' => 'manage-automation', 'category' => 'Administration', 'module' => 'Automation & Email'],
        ];

        // Seed / Update Permissions in database
        foreach ($permissionsData as $item) {
            Permission::updateOrCreate(
                ['name' => $item['name'], 'guard_name' => 'web'],
                ['category' => $item['category'], 'module' => $item['module']]
            );
        }

        // Enforce EXACTLY the four canonical primary roles: Super Admin, Staff, Servant, Parishioner
        $roleSync = app(RoleSynchronizationService::class);
        $roleSync->ensureFourCanonicalRoles(true);

        // --- SEED AUTH USERS ---

        // 1. Fr. Larry as Super Admin
        $frLarryAdmin = Admin::where('email', 'fr.larry@fatimaparish.ph')->first();
        $frLarryUser = User::updateOrCreate(
            ['email' => 'fr.larry@fatimaparish.ph'],
            [
                'name' => "Fr. Hermes 'Larry' Sabud, SM",
                'password' => Hash::make('1917'),
                'pin' => '1917',
                'role' => 'super_admin',
                'status' => 'active',
                'admin_id' => $frLarryAdmin ? $frLarryAdmin->id : 'admin-1',
            ]
        );
        $frLarryUser->syncRoles([RoleSynchronizationService::ROLE_SUPER_ADMIN]);

        // 2. Parish Office Staff (PPC Coordinator): Maria Santos
        $coordinatorUser = User::updateOrCreate(
            ['email' => 'coordinator@fatimaparish.ph'],
            [
                'name' => 'Maria Santos (PPC Coordinator)',
                'password' => Hash::make('2026'),
                'pin' => '2026',
                'role' => 'staff',
                'status' => 'active',
                'admin_id' => 'admin-2',
            ]
        );
        $coordinatorUser->syncRoles([RoleSynchronizationService::ROLE_STAFF]);

        // Ensure Admin record for Coordinator exists
        Admin::updateOrCreate(
            ['id' => 'admin-2'],
            [
                'name' => 'Maria Santos',
                'title' => 'Parish Pastoral Council Coordinator',
                'username' => '@maria.coordinator',
                'email' => 'coordinator@fatimaparish.ph',
                'pin' => '2026',
                'initials' => 'MS',
                'role' => 'Staff',
                'avatar_color' => 'bg-emerald-600',
            ]
        );

        // 3. Parish Office Staff: Bro. Juan Bautista
        $staffUser = User::updateOrCreate(
            ['email' => 'staff@fatimaparish.ph'],
            [
                'name' => 'Bro. Juan Bautista (Sanctuary Staff)',
                'password' => Hash::make('2024'),
                'pin' => '2024',
                'role' => 'staff',
                'status' => 'active',
                'admin_id' => 'admin-3',
            ]
        );
        $staffUser->syncRoles([RoleSynchronizationService::ROLE_STAFF]);

        Admin::updateOrCreate(
            ['id' => 'admin-3'],
            [
                'name' => 'Bro. Juan Bautista',
                'title' => 'Sanctuary Staff & Usher Lead',
                'username' => '@juan.staff',
                'email' => 'staff@fatimaparish.ph',
                'pin' => '2024',
                'initials' => 'JB',
                'role' => 'Staff',
                'avatar_color' => 'bg-indigo-600',
            ]
        );

        // 4. Parishioners (automatically classified as Servant if active in ministry, otherwise Parishioner)
        $parishioners = Parishioner::all();
        foreach ($parishioners as $p) {
            $email = ! empty($p->email) ? $p->email : strtolower(str_replace(' ', '', $p->name)).'@parish.ph';
            $pin = ! empty($p->pin) ? $p->pin : '1119';

            $pUser = User::updateOrCreate(
                ['email' => $email],
                [
                    'name' => $p->name,
                    'password' => Hash::make($pin),
                    'pin' => $pin,
                    'role' => 'parishioner',
                    'status' => 'active',
                    'parishioner_id' => $p->id,
                ]
            );
            $roleSync->syncUserRole($pUser, 'rbac_seeder');
        }

        // 5. Test User (general parishioner without ministry)
        $testUser = User::updateOrCreate(
            ['email' => 'test@example.com'],
            [
                'name' => 'Test User',
                'password' => Hash::make('1234'),
                'pin' => '1234',
                'role' => 'parishioner',
                'status' => 'active',
                'parishioner_id' => null,
            ]
        );
        $testUser->syncRoles([RoleSynchronizationService::ROLE_PARISHIONER]);

        // 6. Seed initial audit activity logs if empty
        if (ActivityLog::count() === 0) {
            ActivityLog::create([
                'user_name' => "Fr. Hermes 'Larry' Sabud, SM",
                'action' => 'SYSTEM_INIT',
                'module' => 'RBAC & Core System',
                'description' => 'System initialized with 51 official permissions and role-based access control matrix.',
                'ip_address' => '127.0.0.1',
                'created_at' => now()->subHours(5),
            ]);
            ActivityLog::create([
                'user_name' => "Fr. Hermes 'Larry' Sabud, SM",
                'action' => 'SCHEDULE_MASS',
                'module' => 'Mass Celebrations',
                'description' => 'Configured Sunday Mass for Oct 22 with 9 ministry slot allocations.',
                'ip_address' => '127.0.0.1',
                'created_at' => now()->subHours(3),
            ]);
            ActivityLog::create([
                'user_name' => 'Maria Santos (PPC Coordinator)',
                'action' => 'MEMBER_SYNC',
                'module' => 'Member Management',
                'description' => 'Verified 3 authentic parish members across Zones 1, 4, and 5.',
                'ip_address' => '127.0.0.1',
                'created_at' => now()->subHours(1),
            ]);
        }

        // 7. Seed initial notifications if empty
        if (Notification::count() === 0) {
            Notification::create([
                'id' => 'notif-1',
                'title' => 'Sunday Mass Preparation',
                'message' => 'Upcoming Sunday Mass scheduled for Oct 22, 4:30 PM. Altar servers and SocCom ministers assigned.',
                'type' => 'event',
                'link' => '/admin',
                'is_read' => false,
                'created_at' => now()->subHours(2),
            ]);
            Notification::create([
                'id' => 'notif-2',
                'title' => 'RBAC Matrix Verified',
                'message' => 'All 51 permissions are fully active in the parish attendance system database.',
                'type' => 'success',
                'link' => '/admin',
                'is_read' => false,
                'created_at' => now()->subMinutes(45),
            ]);
            Notification::create([
                'id' => 'notif-3',
                'title' => 'Kiosk Station Ready',
                'message' => 'Sanctuary Kiosk terminal is primed for real-time presence check-in.',
                'type' => 'info',
                'link' => '/kiosk',
                'is_read' => true,
                'created_at' => now()->subMinutes(10),
            ]);
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }
}
