<?php

namespace Database\Seeders;

use App\Models\AutomationRecipient;
use App\Models\AutomationSetting;
use App\Models\User;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class AutomationSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Initialize Default Automation Settings
        AutomationSetting::instance();

        // 2. Register RBAC Automation Permissions
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        $perms = [
            ['name' => 'view-automation', 'category' => 'Automation', 'module' => 'Automation & Email'],
            ['name' => 'manage-automation', 'category' => 'Automation', 'module' => 'Automation & Email'],
        ];

        foreach ($perms as $p) {
            Permission::updateOrCreate(
                ['name' => $p['name'], 'guard_name' => 'web'],
                ['category' => $p['category'], 'module' => $p['module']]
            );
        }

        // Grant to Super Admin and Admin roles
        $rolesToUpdate = ['super_admin', 'Super Admin', 'admin', 'Admin'];
        foreach ($rolesToUpdate as $roleName) {
            $role = Role::where('name', $roleName)->where('guard_name', 'web')->first();
            if ($role) {
                $role->givePermissionTo(['view-automation', 'manage-automation']);
            }
        }

        // 3. Seed Authorized Recipients
        // Super Administrator
        $frLarry = User::where('email', 'fr.larry@fatimaparish.ph')->first();
        if ($frLarry) {
            AutomationRecipient::updateOrCreate(
                ['email' => $frLarry->email],
                [
                    'user_id' => $frLarry->id,
                    'name' => $frLarry->name,
                    'role_type' => 'super_admin',
                    'ministry' => 'All',
                    'receive_daily' => true,
                    'receive_weekly' => true,
                    'receive_monthly' => true,
                    'receive_reminders' => true,
                    'receive_admin_alerts' => true,
                    'is_active' => true,
                ]
            );
        }

        // Parish Coordinator (Church Administrator)
        $coordinator = User::where('email', 'coordinator@fatimaparish.ph')->first();
        if ($coordinator) {
            AutomationRecipient::updateOrCreate(
                ['email' => $coordinator->email],
                [
                    'user_id' => $coordinator->id,
                    'name' => $coordinator->name,
                    'role_type' => 'coordinator',
                    'ministry' => 'All',
                    'receive_daily' => true,
                    'receive_weekly' => true,
                    'receive_monthly' => true,
                    'receive_reminders' => true,
                    'receive_admin_alerts' => true,
                    'is_active' => true,
                ]
            );
        }

        // Ministry Leaders
        $ministryLeaders = [
            [
                'email' => 'vincentanthony.delacruz8@gmail.com',
                'name' => 'Vincent Anthony P. Dela Cruz',
                'ministry' => 'Altar Server',
            ],
            [
                'email' => 'fernandorowellajane@gmail.com',
                'name' => 'Rowella Jane V. Fernando',
                'ministry' => 'SocCom',
            ],
            [
                'email' => 'jj.csmr@gmail.com',
                'name' => 'Jeian L. Camasura',
                'ministry' => 'Choir',
            ],
            [
                'email' => 'sherylsucayre@gmail.com',
                'name' => 'Sheryl Mae C. Sucayre',
                'ministry' => 'Lector & Commentator',
            ],
            [
                'email' => 'efril.vincent.abayon@gmail.com',
                'name' => 'Efril Vincent Abayon',
                'ministry' => 'LML',
            ],
        ];

        foreach ($ministryLeaders as $leader) {
            $user = User::where('email', $leader['email'])->first();
            AutomationRecipient::updateOrCreate(
                ['email' => $leader['email']],
                [
                    'user_id' => $user ? $user->id : null,
                    'name' => $leader['name'],
                    'role_type' => 'ministry_leader',
                    'ministry' => $leader['ministry'],
                    'receive_daily' => false, // Ministry leaders receive weekly & monthly reports for their ministry
                    'receive_weekly' => true,
                    'receive_monthly' => true,
                    'receive_reminders' => true,
                    'receive_admin_alerts' => false,
                    'is_active' => true,
                ]
            );
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }
}
