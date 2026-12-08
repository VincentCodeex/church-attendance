<?php

namespace App\Listeners;

use App\Events\UserRoleSynchronized;
use App\Models\ActivityLog;

class LogAutomaticRoleChange
{
    public function handle(UserRoleSynchronized $event): void
    {
        ActivityLog::record(
            'AUTO_ROLE_SYNC',
            'Role Synchronization',
            "Automatically updated {$event->user->name} ({$event->user->email}) from '{$event->previousRole}' to '{$event->newRole}'. Reason: {$event->reason} [Trigger: {$event->trigger}]"
        );
    }
}
