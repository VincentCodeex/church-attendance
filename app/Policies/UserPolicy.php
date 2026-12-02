<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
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
     * Determine whether the user can view any models.
     */
    public function viewAny(User $user): bool
    {
        return $user->can('manage users') || $user->hasRole(['admin', 'Admin', 'super_admin', 'Super Admin']);
    }

    /**
     * Determine whether the user can view the model.
     * Prevents IDOR by ensuring regular users can only view their own user account.
     */
    public function view(User $user, User $model): bool
    {
        if ($user->id === $model->id) {
            return true;
        }

        return $user->can('manage users') || $user->hasRole(['admin', 'Admin', 'super_admin', 'Super Admin']);
    }

    /**
     * Determine whether the user can update the model.
     * Prevents IDOR by strictly ensuring regular users can only edit their own user account.
     * Administrators cannot edit Super Admins unless they are Super Admin themselves.
     */
    public function update(User $user, User $model): bool
    {
        // Own account update
        if ($user->id === $model->id) {
            return true;
        }

        // Administrative update
        if ($user->can('manage users') || $user->hasRole(['admin', 'Admin'])) {
            // Cannot modify a Super Admin unless user is a Super Admin
            if ($model->hasRole(['super_admin', 'Super Admin']) || $model->role === 'super_admin') {
                return false;
            }

            return true;
        }

        return false;
    }

    /**
     * Determine whether the user can delete the model.
     */
    public function delete(User $user, User $model): bool
    {
        // A user cannot delete their own account via standard admin CRUD
        if ($user->id === $model->id) {
            return false;
        }

        // Only Super Admin can delete admin or super admin accounts
        if ($model->hasRole(['super_admin', 'Super Admin', 'admin', 'Admin'])) {
            return $user->hasRole(['super_admin', 'Super Admin']) || $user->role === 'super_admin';
        }

        return $user->can('manage users') || $user->hasRole(['admin', 'Admin', 'super_admin', 'Super Admin']);
    }
}
