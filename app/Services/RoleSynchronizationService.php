<?php

namespace App\Services;

use App\Events\UserRoleSynchronized;
use App\Models\Admin;
use App\Models\Ministry;
use App\Models\Parishioner;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleSynchronizationService
{
    public const ROLE_SUPER_ADMIN = 'Super Admin';

    public const ROLE_STAFF = 'Staff';

    public const ROLE_SERVANT = 'Servant';

    public const ROLE_PARISHIONER = 'Parishioner';

    /**
     * Exact four canonical roles maintained across the entire system.
     *
     * @var array<int, string>
     */
    public const CANONICAL_ROLES = [
        self::ROLE_SUPER_ADMIN,
        self::ROLE_STAFF,
        self::ROLE_SERVANT,
        self::ROLE_PARISHIONER,
    ];

    /**
     * Canonical slug stored in users.role for each primary Spatie role.
     *
     * @var array<string, string>
     */
    public const ROLE_SLUGS = [
        self::ROLE_SUPER_ADMIN => 'super_admin',
        self::ROLE_STAFF => 'staff',
        self::ROLE_SERVANT => 'servant',
        self::ROLE_PARISHIONER => 'parishioner',
    ];

    /**
     * Normalize any role input (slug or display name) into one of the four canonical roles.
     */
    public static function normalizeRoleName(?string $role): ?string
    {
        $clean = strtolower(trim((string) $role));

        return match ($clean) {
            'super_admin', 'super admin', 'parish_priest', 'parish priest' => self::ROLE_SUPER_ADMIN,
            'staff', 'admin', 'administrator', 'coordinator', 'parish staff' => self::ROLE_STAFF,
            'servant', 'ministry_member', 'ministry member' => self::ROLE_SERVANT,
            'parishioner', 'user', 'member' => self::ROLE_PARISHIONER,
            default => null,
        };
    }

    /**
     * Convert a canonical role display name to its users.role column slug.
     */
    public static function toSlug(string $canonicalRole): string
    {
        return self::ROLE_SLUGS[$canonicalRole] ?? 'parishioner';
    }

    /**
     * Ensure EXACTLY the four canonical roles exist in the Spatie roles table (guard: web)
     * with their complete permission matrices, migrating any legacy/duplicate role links
     * before removing obsolete role records.
     */
    public function ensureFourCanonicalRoles(bool $resetRolePermissions = false): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        $canonicalRoleModels = [];
        foreach (self::CANONICAL_ROLES as $canonicalName) {
            // Find exact match first, or case-insensitive match (MySQL utf8mb4_unicode_ci compatibility)
            $allWebRoles = Role::where('guard_name', 'web')->get();
            $exact = $allWebRoles->first(fn (Role $r) => $r->name === $canonicalName);
            if (! $exact) {
                $ciMatch = $allWebRoles->first(fn (Role $r) => strtolower($r->name) === strtolower($canonicalName));
                if ($ciMatch) {
                    $ciMatch->name = $canonicalName;
                    $ciMatch->save();
                    $exact = $ciMatch;
                } else {
                    $exact = Role::create(['name' => $canonicalName, 'guard_name' => 'web']);
                }
            }
            $canonicalRoleModels[$canonicalName] = $exact;
        }

        $superAdminRole = $canonicalRoleModels[self::ROLE_SUPER_ADMIN];
        $staffRole = $canonicalRoleModels[self::ROLE_STAFF];
        $servantRole = $canonicalRoleModels[self::ROLE_SERVANT];
        $parishionerRole = $canonicalRoleModels[self::ROLE_PARISHIONER];

        // Ensure all core permissions exist
        $allPermissions = Permission::where('guard_name', 'web')->pluck('name')->all();

        // 1. Super Admin always receives ALL permissions
        if (! empty($allPermissions)) {
            $superAdminRole->syncPermissions($allPermissions);
        }

        // 2. Staff (verified parish office personnel — default matrix, customizable by Super Admin)
        if ($resetRolePermissions || $staffRole->permissions()->count() === 0) {
            $staffPermNames = [
                'view-dashboard',
                'view staff dashboard',
                'access-kiosk-checkin',
                'record-kiosk-attendance',
                'record-manual-attendance',
                'record kiosk attendance',
                'view-mass-schedules',
                'view mass schedules',
                'create-mass',
                'edit-mass',
                'assign-ministry-slots',
                'assign ministry slots',
                'complete-mass',
                'complete mass',
                'view-parishioners-database',
                'create-parishioner',
                'edit-parishioner',
                'print-parishioner-pass',
                'view members',
                'create members',
                'edit members',
                'archive members',
                'view attendance',
                'create attendance',
                'edit attendance',
                'mark absent excused',
                'view-pastoral-reports',
                'view reports',
                'export-reports',
                'export reports',
                'view notifications',
                'view-households',
                'manage-households',
                'view-announcements',
                'manage-announcements',
                'view-appointments',
                'approve-appointments',
                'manage-appointments',
                'view-events',
                'manage-events',
                'view-ministries',
                'manage-ministries',
            ];
            $existingStaffPerms = array_values(array_intersect($staffPermNames, $allPermissions));
            $staffRole->syncPermissions($existingStaffPerms);
        }

        // 3. Servant (verified active ministry member — default matrix, customizable by Super Admin)
        if ($resetRolePermissions || $servantRole->permissions()->count() === 0) {
            $servantPermNames = [
                'view-dashboard',
                'view user dashboard',
                'view attendance',
                'view-mass-schedules',
                'view mass schedules',
                'view-announcements',
                'view-events',
                'view-ministries',
                'view notifications',
            ];
            $existingServantPerms = array_values(array_intersect($servantPermNames, $allPermissions));
            $servantRole->syncPermissions($existingServantPerms);
        }

        // 4. Parishioner (general registered member — default matrix, customizable by Super Admin)
        if ($resetRolePermissions || $parishionerRole->permissions()->count() === 0) {
            $parishionerPermNames = [
                'view-dashboard',
                'view user dashboard',
                'view-mass-schedules',
                'view mass schedules',
                'view-announcements',
                'view-appointments',
                'request-appointments',
                'view-events',
                'view-households',
                'view notifications',
            ];
            $existingParishionerPerms = array_values(array_intersect($parishionerPermNames, $allPermissions));
            $parishionerRole->syncPermissions($existingParishionerPerms);
        }

        // Migrate any users attached to legacy/duplicate roles before deleting obsolete roles
        // Use PHP exact comparison so MySQL case-insensitive collations never retain mismatched casing
        $legacyRoles = Role::where('guard_name', 'web')
            ->get()
            ->filter(fn (Role $r) => ! in_array($r->name, self::CANONICAL_ROLES, true));

        foreach ($legacyRoles as $legacyRole) {
            $mapped = self::normalizeRoleName($legacyRole->name);
            $userIds = DB::table(config('permission.table_names.model_has_roles', 'model_has_roles'))
                ->where('role_id', $legacyRole->id)
                ->where('model_type', User::class)
                ->pluck('model_id');

            foreach (User::whereIn('id', $userIds)->get() as $u) {
                if ($mapped && ! $u->hasRole($mapped)) {
                    $u->assignRole($mapped);
                }
            }

            $legacyRole->syncPermissions([]);
            $legacyRole->delete();
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }

    /**
     * Check whether the user is an authorized Super Admin whose role must NEVER be downgraded.
     */
    public function isProtectedSuperAdmin(User $user): bool
    {
        $colRole = strtolower(trim((string) $user->role));
        if (in_array($colRole, ['super_admin', 'super admin'], true)) {
            return true;
        }

        if ($user->roles->contains(fn ($r) => in_array(strtolower($r->name), ['super_admin', 'super admin'], true))) {
            return true;
        }

        $adminRecord = $this->findVerifiedAdminRecord($user);
        if ($adminRecord) {
            if ($adminRecord->id === 'admin-1') {
                return true;
            }
            $adminRoleLower = strtolower((string) $adminRecord->role);
            if (str_contains($adminRoleLower, 'super admin') || str_contains($adminRoleLower, 'parish priest')) {
                return true;
            }
        }

        return false;
    }

    /**
     * Check whether the user is verified parish office Staff through existing administrative records.
     * Ordinary parishioners are NEVER promoted to Staff merely because of stray permissions.
     */
    public function isVerifiedStaff(User $user): bool
    {
        if ($this->isProtectedSuperAdmin($user)) {
            return false;
        }

        // Primary evidence: verified record in the admins table (by admin_id or email)
        $adminRecord = $this->findVerifiedAdminRecord($user);
        if ($adminRecord !== null) {
            return true;
        }

        // Secondary evidence: explicitly registered as Staff/Coordinator/Admin without being a plain parishioner
        $colRole = strtolower(trim((string) $user->role));
        if (in_array($colRole, ['staff', 'coordinator', 'admin'], true) && empty($user->parishioner_id)) {
            return true;
        }

        if ($user->roles->contains(fn ($r) => $r->name === self::ROLE_STAFF) && empty($user->parishioner_id)) {
            return true;
        }

        return false;
    }

    /**
     * Locate a verified Admin office personnel record for this user.
     */
    public function findVerifiedAdminRecord(User $user): ?Admin
    {
        if (! empty($user->admin_id)) {
            $byId = Admin::find($user->admin_id);
            if ($byId) {
                return $byId;
            }
        }

        if (! empty($user->email)) {
            return Admin::whereRaw('LOWER(email) = ?', [strtolower(trim($user->email))])->first();
        }

        return null;
    }

    /**
     * Locate the linked Parishioner profile for this user without creating duplicate records.
     */
    public function findLinkedParishioner(User $user): ?Parishioner
    {
        if (! empty($user->parishioner_id)) {
            $byId = Parishioner::with('ministries')->find($user->parishioner_id);
            if ($byId) {
                return $byId;
            }
        }

        if (! empty($user->email)) {
            $byEmail = Parishioner::with('ministries')
                ->whereRaw('LOWER(email) = ?', [strtolower(trim($user->email))])
                ->first();
            if ($byEmail) {
                // Link existing profile cleanly without duplication
                if (empty($user->parishioner_id)) {
                    $user->parishioner_id = $byEmail->id;
                    $user->saveQuietly();
                }

                return $byEmail;
            }
        }

        return null;
    }

    /**
     * Determine whether a parishioner holds at least one active membership in a recognized church ministry.
     * Also reconciles any legacy single-column ministry value into the multi-ministry pivot table.
     */
    public function hasActiveMinistryMembership(Parishioner $parishioner): bool
    {
        $membershipStatus = strtolower(trim((string) ($parishioner->membership_status ?? 'Active')));
        if ($parishioner->is_active === false || in_array($membershipStatus, ['inactive', 'transferred', 'deceased'], true)) {
            return false;
        }

        // Reconcile legacy ministry column into ministry_parishioner pivot if active & non-'None'
        $legacyMinistry = trim((string) ($parishioner->ministry ?? ''));
        $hasPivot = $parishioner->ministries()->where('ministries.is_active', true)->exists();

        if (! $hasPivot && $legacyMinistry !== '' && strtolower($legacyMinistry) !== 'none') {
            $ministry = Ministry::firstOrCreate(
                ['slug' => Str::slug($legacyMinistry)],
                [
                    'name' => $legacyMinistry,
                    'description' => "Parish ministry: {$legacyMinistry}",
                    'is_active' => true,
                ]
            );

            if ($ministry->is_active) {
                $parishioner->ministries()->syncWithoutDetaching([
                    $ministry->id => [
                        'role_in_ministry' => 'Member',
                        'is_primary' => true,
                        'joined_at' => $parishioner->join_date ? $parishioner->join_date->format('Y-m-d') : now()->toDateString(),
                    ],
                ]);
                $hasPivot = true;
            }
        }

        return $hasPivot;
    }

    /**
     * Automatically detect the exact canonical role for a user based on verified evidence.
     * Returns null when evidence is insufficient so existing roles are preserved instead of guessed.
     *
     * @return array{role: string, slug: string, reason: string}|null
     */
    public function determineRoleForUser(User $user): ?array
    {
        $user->loadMissing(['roles', 'parishioner.ministries']);

        // 1. Protected Super Admin (never downgraded)
        if ($this->isProtectedSuperAdmin($user)) {
            return [
                'role' => self::ROLE_SUPER_ADMIN,
                'slug' => self::ROLE_SLUGS[self::ROLE_SUPER_ADMIN],
                'reason' => 'Preserved authorized Super Admin account privileges.',
            ];
        }

        // 2. Verified Parish Office Staff (never downgraded by ministry membership changes)
        if ($this->isVerifiedStaff($user)) {
            $adminRecord = $this->findVerifiedAdminRecord($user);
            $detail = $adminRecord
                ? "Verified parish office administrative record ({$adminRecord->id}: {$adminRecord->title})."
                : 'Verified parish office Staff account.';

            return [
                'role' => self::ROLE_STAFF,
                'slug' => self::ROLE_SLUGS[self::ROLE_STAFF],
                'reason' => $detail,
            ];
        }

        // 3 & 4. Parishioner record check -> Servant (active ministry) vs Parishioner (no active ministry)
        $parishioner = $this->findLinkedParishioner($user);
        if ($parishioner) {
            if ($this->hasActiveMinistryMembership($parishioner)) {
                $ministryNames = $parishioner->ministries()
                    ->where('ministries.is_active', true)
                    ->pluck('ministries.name')
                    ->implode(', ');

                return [
                    'role' => self::ROLE_SERVANT,
                    'slug' => self::ROLE_SLUGS[self::ROLE_SERVANT],
                    'reason' => "Verified active church ministry membership ({$ministryNames}).",
                ];
            }

            return [
                'role' => self::ROLE_PARISHIONER,
                'slug' => self::ROLE_SLUGS[self::ROLE_PARISHIONER],
                'reason' => 'Registered parishioner with no active church ministry membership.',
            ];
        }

        // 4b. Ordinary registered account with no admin record and no ministry membership
        $normalizedCurrent = self::normalizeRoleName($user->role)
            ?? ($user->roles->first() ? self::normalizeRoleName($user->roles->first()->name) : null);

        if (in_array($normalizedCurrent, [self::ROLE_PARISHIONER, self::ROLE_SERVANT], true)) {
            return [
                'role' => self::ROLE_PARISHIONER,
                'slug' => self::ROLE_SLUGS[self::ROLE_PARISHIONER],
                'reason' => 'Registered parish user without verified office personnel or active ministry record.',
            ];
        }

        // 5. Insufficient information -> preserve existing role rather than guessing
        return null;
    }

    /**
     * Synchronize a single user's role in the database, refresh Spatie caches,
     * and dispatch audit event if the role actually changed.
     *
     * @return array{changed: bool, user_id: int, email: string, previous: string, current: string, reason: string}
     */
    public function syncUserRole(User $user, string $trigger = 'automatic_sync'): array
    {
        $user->load(['roles', 'parishioner.ministries']);

        $currentSpatieRoles = $user->roles->pluck('name')->values()->all();
        $previousLabel = ! empty($currentSpatieRoles)
            ? implode(', ', $currentSpatieRoles)
            : (string) ($user->role ?: 'none');

        $decision = $this->determineRoleForUser($user);
        if ($decision === null) {
            return [
                'changed' => false,
                'user_id' => $user->id,
                'email' => $user->email,
                'previous' => $previousLabel,
                'current' => $previousLabel,
                'reason' => 'Insufficient evidence; existing role preserved.',
            ];
        }

        $targetRole = $decision['role'];
        $targetSlug = $decision['slug'];

        // Ensure canonical role exists (handles fresh test environments cleanly)
        Role::firstOrCreate(['name' => $targetRole, 'guard_name' => 'web']);

        $needsColumnUpdate = $user->role !== $targetSlug;
        $needsSpatieSync = $currentSpatieRoles !== [$targetRole];

        if (! $needsColumnUpdate && ! $needsSpatieSync) {
            return [
                'changed' => false,
                'user_id' => $user->id,
                'email' => $user->email,
                'previous' => $targetRole,
                'current' => $targetRole,
                'reason' => $decision['reason'],
            ];
        }

        $user->role = $targetSlug;
        $user->saveQuietly();
        $user->syncRoles([$targetRole]);

        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        UserRoleSynchronized::dispatch(
            $user->fresh(['roles']),
            $previousLabel,
            $targetRole,
            $decision['reason'],
            $trigger
        );

        return [
            'changed' => true,
            'user_id' => $user->id,
            'email' => $user->email,
            'previous' => $previousLabel,
            'current' => $targetRole,
            'reason' => $decision['reason'],
        ];
    }

    /**
     * Synchronize the user account linked to a parishioner whenever their ministry or status changes.
     */
    public function syncForParishioner(Parishioner $parishioner, string $trigger = 'ministry_membership_changed'): ?array
    {
        $user = User::where('parishioner_id', $parishioner->id)->first();
        if (! $user && ! empty($parishioner->email)) {
            $user = User::whereRaw('LOWER(email) = ?', [strtolower(trim($parishioner->email))])->first();
            if ($user && empty($user->parishioner_id)) {
                $user->parishioner_id = $parishioner->id;
                $user->saveQuietly();
            }
        }

        if (! $user) {
            return null;
        }

        return $this->syncUserRole($user, $trigger);
    }

    /**
     * Execute full automatic role consolidation & correction across all existing user accounts.
     *
     * @return array{
     *     roles: array<int, string>,
     *     total_users: int,
     *     updated_count: int,
     *     preserved_count: int,
     *     counts_by_role: array<string, int>,
     *     changes: array<int, array<string, mixed>>
     * }
     */
    public function reconcileAllAccounts(string $trigger = 'automatic_reconciliation'): array
    {
        $this->ensureFourCanonicalRoles();

        $users = User::with(['roles', 'parishioner.ministries'])->orderBy('id')->get();
        $changes = [];
        $updatedCount = 0;
        $preservedCount = 0;

        foreach ($users as $user) {
            $result = $this->syncUserRole($user, $trigger);
            if ($result['changed']) {
                $updatedCount++;
                $changes[] = $result;
            } else {
                $preservedCount++;
            }
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        $countsByRole = [];
        foreach (self::CANONICAL_ROLES as $roleName) {
            $countsByRole[$roleName] = User::role($roleName)->count();
        }

        return [
            'roles' => Role::where('guard_name', 'web')->orderBy('id')->pluck('name')->values()->all(),
            'total_users' => $users->count(),
            'updated_count' => $updatedCount,
            'preserved_count' => $preservedCount,
            'counts_by_role' => $countsByRole,
            'changes' => $changes,
        ];
    }
}
