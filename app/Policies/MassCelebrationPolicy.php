<?php

namespace App\Policies;

use App\Models\MassCelebration;
use App\Models\User;

class MassCelebrationPolicy
{
    /**
     * Super Admin bypass for all abilities.
     */
    public function before(User $user, string $ability): ?bool
    {
        if ($user->hasRole(['super_admin', 'Super Admin']) || $user->role === 'super_admin') {
            return true;
        }

        return null;
    }

    /**
     * Determine whether the user can view any mass celebrations.
     */
    public function viewAny(User $user): bool
    {
        return true;
    }

    /**
     * Determine whether the user can view the mass celebration.
     */
    public function view(User $user, MassCelebration $mass): bool
    {
        return true;
    }

    /**
     * Determine whether the user can create mass celebrations.
     */
    public function create(User $user): bool
    {
        return $user->can('create-mass')
            || $user->can('manage mass schedules')
            || $user->hasRole(['admin', 'Admin']);
    }

    /**
     * Determine whether the user can update the mass celebration.
     */
    public function update(User $user, MassCelebration $mass): bool
    {
        return $user->can('edit-mass')
            || $user->can('manage mass schedules')
            || $user->hasRole(['admin', 'Admin']);
    }

    /**
     * Determine whether the user can delete the mass celebration.
     */
    public function delete(User $user, MassCelebration $mass): bool
    {
        return $user->can('delete-mass')
            || $user->can('manage mass schedules')
            || $user->hasRole(['admin', 'Admin']);
    }

    /**
     * Determine whether the user can assign ministry slots.
     */
    public function assignSlots(User $user, MassCelebration $mass): bool
    {
        return $user->can('assign-ministry-slots')
            || $user->can('assign ministry slots')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can complete the mass celebration.
     */
    public function complete(User $user, MassCelebration $mass): bool
    {
        return $user->can('complete-mass')
            || $user->can('complete mass')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can reopen the mass celebration.
     */
    public function reopen(User $user, MassCelebration $mass): bool
    {
        return $user->can('reopen-mass')
            || $user->can('manage mass schedules')
            || $user->hasRole(['admin', 'Admin']);
    }
}
