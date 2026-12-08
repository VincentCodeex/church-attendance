<?php

namespace App\Console\Commands;

use App\Services\RoleSynchronizationService;
use Illuminate\Console\Command;

class SyncParishUserRoles extends Command
{
    protected $signature = 'parish:sync-roles {--trigger=artisan_sync : Audit trigger label}';

    protected $description = 'Consolidate the RBAC system to the 4 canonical roles (Super Admin, Staff, Servant, Parishioner) and automatically synchronize all user role assignments.';

    public function handle(RoleSynchronizationService $service): int
    {
        $trigger = (string) $this->option('trigger');
        $summary = $service->reconcileAllAccounts($trigger);

        $this->info('Canonical Roles Verified ('.count($summary['roles']).'): '.implode(', ', $summary['roles']));
        $this->info("Total Users Inspected: {$summary['total_users']} | Updated: {$summary['updated_count']} | Preserved: {$summary['preserved_count']}");

        foreach ($summary['counts_by_role'] as $roleName => $count) {
            $this->line("  - {$roleName}: {$count}");
        }

        if (! empty($summary['changes'])) {
            $this->newLine();
            $this->info('Automatic Role Changes Recorded in Audit Log:');
            foreach ($summary['changes'] as $change) {
                $this->line("  * [{$change['user_id']}] {$change['email']}: {$change['previous']} -> {$change['current']} ({$change['reason']})");
            }
        }

        return self::SUCCESS;
    }
}
