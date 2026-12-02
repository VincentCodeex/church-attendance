<?php

namespace App\Policies;

use App\Models\Parishioner;
use App\Models\User;

class ParishionerPolicy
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
     * Determine whether the user can view any parishioners.
     */
    public function viewAny(User $user): bool
    {
        return $user->can('view-parishioners-database')
            || $user->can('view members')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can view the parishioner record.
     * IDOR protection: A parishioner can view their own profile, or authorized staff/admin can view.
     */
    public function view(User $user, Parishioner $parishioner): bool
    {
        if (! empty($user->parishioner_id) && $user->parishioner_id === $parishioner->id) {
            return true;
        }

        return $user->can('view-parishioners-database')
            || $user->can('view members')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can create parishioners.
     */
    public function create(User $user): bool
    {
        return $user->can('create-parishioner')
            || $user->can('create members')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can update the parishioner.
     * IDOR protection: A parishioner cannot update another parishioner's profile.
     */
    public function update(User $user, Parishioner $parishioner): bool
    {
        if (! empty($user->parishioner_id) && $user->parishioner_id === $parishioner->id) {
            return true;
        }

        return $user->can('edit-parishioner')
            || $user->can('edit members')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can delete the parishioner.
     */
    public function delete(User $user, Parishioner $parishioner): bool
    {
        return $user->can('delete-parishioner')
            || $user->can('delete members')
            || $user->hasRole(['admin', 'Admin']);
    }

    /**
     * Determine whether the user can archive the parishioner.
     */
    public function archive(User $user, Parishioner $parishioner): bool
    {
        return $user->can('archive members')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can restore the parishioner.
     */
    public function restore(User $user, Parishioner $parishioner): bool
    {
        return $user->can('restore members')
            || $user->hasRole(['admin', 'Admin']);
    }
}
