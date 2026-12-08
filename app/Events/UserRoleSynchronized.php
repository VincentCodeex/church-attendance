<?php

namespace App\Events;

use App\Models\User;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class UserRoleSynchronized
{
    use Dispatchable, SerializesModels;

    public function __construct(
        public User $user,
        public string $previousRole,
        public string $newRole,
        public string $reason,
        public string $trigger = 'automatic_sync',
    ) {}
}
