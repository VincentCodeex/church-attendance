<?php

namespace App\Policies;

use App\Models\AttendanceRecord;
use App\Models\User;

class AttendanceRecordPolicy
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
     * Determine whether the user can view any attendance records.
     */
    public function viewAny(User $user): bool
    {
        return $user->can('view attendance')
            || $user->can('view-dashboard')
            || $user->hasRole(['admin', 'Admin', 'staff', 'Staff', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can view the attendance record.
     * IDOR protection: Parishioner can view their own record; staff/admin can view all.
     */
    public function view(User $user, AttendanceRecord $record): bool
    {
        if (! empty($user->parishioner_id) && $user->parishioner_id === $record->parishioner_id) {
            return true;
        }

        return $user->can('view attendance')
            || $user->hasRole(['admin', 'Admin', 'staff', 'Staff', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can create attendance records.
     */
    public function create(User $user): bool
    {
        return $user->can('create attendance')
            || $user->can('record-manual-attendance')
            || $user->can('record-kiosk-attendance')
            || $user->can('access-kiosk-checkin')
            || $user->hasRole(['admin', 'Admin', 'staff', 'Staff', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can update the attendance record.
     */
    public function update(User $user, AttendanceRecord $record): bool
    {
        return $user->can('edit attendance')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can delete the attendance record.
     */
    public function delete(User $user, AttendanceRecord $record): bool
    {
        return $user->can('delete attendance')
            || $user->can('delete-attendance')
            || $user->hasRole(['admin', 'Admin']);
    }

    /**
     * Determine whether the user can mark attendance as excused.
     */
    public function excuse(User $user): bool
    {
        return $user->can('mark absent excused')
            || $user->hasRole(['admin', 'Admin', 'coordinator', 'Coordinator']);
    }

    /**
     * Determine whether the user can report inability to serve (self or administrative).
     */
    public function reportAbsence(User $user, ?string $targetParishionerId = null): bool
    {
        if ($user->hasRole(['admin', 'Admin', 'staff', 'Staff', 'coordinator', 'Coordinator', 'super_admin', 'Super Admin'])) {
            return true;
        }

        if (! empty($user->parishioner_id) && ($targetParishionerId === null || $user->parishioner_id === $targetParishionerId)) {
            return true;
        }

        return false;
    }

    /**
     * Determine whether the user can revoke an absence report.
     */
    public function revokeAbsence(User $user, ?string $targetParishionerId = null): bool
    {
        return $this->reportAbsence($user, $targetParishionerId);
    }
}
