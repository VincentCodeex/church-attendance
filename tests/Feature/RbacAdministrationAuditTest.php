<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Household;
use App\Models\Ministry;
use App\Models\Parishioner;
use App\Models\User;
use Database\Seeders\IntegratedParishSeeder;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class RbacAdministrationAuditTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $staff;

    protected User $servant;

    protected User $parishioner;

    protected Parishioner $servantProfile;

    protected Parishioner $parishionerProfile;

    protected Parishioner $otherParishioner;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();

        $this->seed(RbacPermissionSeeder::class);
        $this->seed(IntegratedParishSeeder::class);

        $this->superAdmin = User::where('email', 'fr.larry@fatimaparish.ph')->firstOrFail();

        $this->staff = User::create([
            'name' => 'Office Staff Member',
            'email' => 'office.staff@fatimaparish.ph',
            'password' => Hash::make('2025'),
            'role' => 'staff',
            'status' => 'active',
        ]);
        $this->staff->syncRoles(['Staff']);

        $choir = Ministry::where('name', 'Choir')->firstOrFail();

        $this->servantProfile = Parishioner::create([
            'id' => 'par-servant-audit',
            'member_id' => 'FAT-2026-901',
            'name' => 'Elena Servant',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario',
            'ministry' => 'Choir',
            'pin' => '3344',
            'email' => 'elena.servant@fatimaparish.ph',
            'phone' => '09171112233',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
        $this->servantProfile->ministries()->syncWithoutDetaching([
            $choir->id => ['role_in_ministry' => 'Member', 'is_primary' => true],
        ]);
        $this->servant = User::create([
            'name' => 'Elena Servant',
            'email' => 'elena.servant@fatimaparish.ph',
            'password' => Hash::make('3344'),
            'role' => 'servant',
            'status' => 'active',
            'parishioner_id' => $this->servantProfile->id,
        ]);
        $this->servant->syncRoles(['Servant']);

        $this->parishionerProfile = Parishioner::create([
            'id' => 'par-member-audit',
            'member_id' => 'FAT-2026-902',
            'name' => 'Mateo Parishioner',
            'zone' => 'Zone 2',
            'gkk' => 'San Roque',
            'ministry' => 'None',
            'pin' => '5566',
            'email' => 'mateo.parishioner@fatimaparish.ph',
            'phone' => '09172223344',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
        $this->parishioner = User::create([
            'name' => 'Mateo Parishioner',
            'email' => 'mateo.parishioner@fatimaparish.ph',
            'password' => Hash::make('5566'),
            'role' => 'parishioner',
            'status' => 'active',
            'parishioner_id' => $this->parishionerProfile->id,
        ]);
        $this->parishioner->syncRoles(['Parishioner']);

        $this->otherParishioner = Parishioner::create([
            'id' => 'par-other-audit',
            'member_id' => 'FAT-2026-903',
            'name' => 'Private Other Member',
            'zone' => 'Zone 3',
            'gkk' => 'Sto. Nino',
            'ministry' => 'None',
            'pin' => '7788',
            'email' => 'private.other@fatimaparish.ph',
            'phone' => '09173334455',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
    }

    public function test_four_role_default_boundaries_are_strictly_enforced(): void
    {
        // Super Admin has full administrative access
        $this->actingAs($this->superAdmin)->getJson('/api/parish/analytics/summary')->assertOk();
        $this->actingAs($this->superAdmin)->getJson('/api/parish/roles')->assertOk();
        $this->actingAs($this->superAdmin)->getJson('/api/parish/permissions')->assertOk();
        $this->actingAs($this->superAdmin)->getJson('/api/parish/activity-logs')->assertOk();
        $this->actingAs($this->superAdmin)->getJson('/api/parish/automation/overview')->assertOk();

        // Staff has Parish Management, Attendance, Parish Services by default, NOT Analytics or Administration
        $this->actingAs($this->staff)->getJson('/api/parish/households')->assertOk();
        $this->actingAs($this->staff)->getJson('/api/parish/ministries')->assertOk();
        $this->actingAs($this->staff)->getJson('/api/parish/announcements')->assertOk();
        $this->actingAs($this->staff)->getJson('/api/parish/appointments')->assertOk();
        $this->actingAs($this->staff)->getJson('/api/parish/events')->assertOk();

        $this->actingAs($this->staff)->getJson('/api/parish/analytics/summary')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/roles')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/permissions')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/activity-logs')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/automation/overview')->assertForbidden();
        $this->actingAs($this->staff)->postJson('/api/parish/settings', ['parishName' => 'Hacked'])->assertForbidden();

        // Servant accesses My Ministry, Announcements, Events; blocked from Analytics & Admin
        $this->actingAs($this->servant)->getJson('/api/parish/ministries')->assertOk();
        $this->actingAs($this->servant)->getJson('/api/parish/announcements')->assertOk();
        $this->actingAs($this->servant)->getJson('/api/parish/events')->assertOk();
        $this->actingAs($this->servant)->getJson('/api/parish/analytics/summary')->assertForbidden();
        $this->actingAs($this->servant)->getJson('/api/parish/activity-logs')->assertForbidden();
        $this->actingAs($this->servant)->getJson('/api/parish/roles')->assertForbidden();
        $this->actingAs($this->servant)->postJson('/api/parish/ministries', ['name' => 'Unauthorized'])->assertForbidden();

        // Parishioner accesses Announcements, Events, Appointments, Own Household; blocked from Ministries, Analytics & Admin
        $this->actingAs($this->parishioner)->getJson('/api/parish/announcements')->assertOk();
        $this->actingAs($this->parishioner)->getJson('/api/parish/events')->assertOk();
        $this->actingAs($this->parishioner)->getJson('/api/parish/appointments')->assertOk();
        $this->actingAs($this->parishioner)->getJson('/api/parish/households')->assertOk();
        $this->actingAs($this->parishioner)->getJson('/api/parish/ministries')->assertForbidden();
        $this->actingAs($this->parishioner)->getJson('/api/parish/analytics/summary')->assertForbidden();
        $this->actingAs($this->parishioner)->getJson('/api/parish/activity-logs')->assertForbidden();
        $this->actingAs($this->parishioner)->getJson('/api/parish/roles')->assertForbidden();
    }

    public function test_dynamic_rbac_permission_changes_immediately_enforce_backend_access(): void
    {
        $staffRole = Role::where('name', 'Staff')->firstOrFail();

        // 1. Grant view-analytics to Staff -> immediately unlocks /api/parish/analytics/summary
        $currentPerms = $staffRole->permissions()->pluck('name')->all();
        $this->actingAs($this->superAdmin)
            ->putJson("/api/parish/roles/{$staffRole->id}/permissions", [
                'permissions' => array_values(array_unique([...$currentPerms, 'view-analytics'])),
            ])
            ->assertOk();

        $this->staff->refresh();
        $this->actingAs($this->staff)->getJson('/api/parish/analytics/summary')->assertOk();

        // 2. Revoke announcements, households, ministries, events, appointments, analytics from Staff
        $this->actingAs($this->superAdmin)
            ->putJson("/api/parish/roles/{$staffRole->id}/permissions", [
                'permissions' => ['view-dashboard'],
            ])
            ->assertOk();

        $this->staff->refresh();
        $this->actingAs($this->staff)->getJson('/api/parish/analytics/summary')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/announcements')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/households')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/ministries')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/events')->assertForbidden();
        $this->actingAs($this->staff)->getJson('/api/parish/appointments')->assertForbidden();

        // 3. Non-super-admin cannot modify role permissions
        $this->actingAs($this->staff)
            ->putJson("/api/parish/roles/{$staffRole->id}/permissions", [
                'permissions' => ['view-analytics', 'manage settings'],
            ])
            ->assertForbidden();
    }

    public function test_administration_user_management_crud_status_and_password_reset(): void
    {
        // 1. Create Staff user via User Management
        $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/users/admin', [
                'name' => 'New Parish Secretary',
                'email' => 'secretary.new@fatimaparish.ph',
                'pin' => '4567',
                'role' => 'Staff',
                'title' => 'Parish Secretary',
            ])
            ->assertOk();

        $createdUser = User::where('email', 'secretary.new@fatimaparish.ph')->firstOrFail();
        $createdUserId = $createdUser->id;
        $this->assertSame('staff', $createdUser->role);
        $this->assertTrue($createdUser->hasRole('Staff'));

        // 2. Duplicate email is rejected
        $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/users/admin', [
                'name' => 'Duplicate Secretary',
                'email' => 'secretary.new@fatimaparish.ph',
                'pin' => '4567',
                'role' => 'Staff',
            ])
            ->assertStatus(422);

        // 3. Edit user details
        $this->actingAs($this->superAdmin)
            ->putJson("/api/parish/users/{$createdUserId}", [
                'name' => 'Updated Parish Secretary',
                'email' => 'secretary.updated@fatimaparish.ph',
                'title' => 'Senior Parish Secretary',
            ])
            ->assertOk();

        $createdUser->refresh();
        $this->assertSame('Updated Parish Secretary', $createdUser->name);
        $this->assertSame('secretary.updated@fatimaparish.ph', $createdUser->email);

        // 4. Self role change & self deactivation are blocked
        $this->actingAs($this->superAdmin)
            ->putJson("/api/parish/users/{$this->superAdmin->id}/role", ['role' => 'Staff'])
            ->assertForbidden();

        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/users/{$this->superAdmin->id}/status", ['status' => 'inactive'])
            ->assertForbidden();

        // 5. Deactivate user -> login is rejected with 403
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/users/{$createdUserId}/status", ['status' => 'inactive'])
            ->assertOk();

        $this->assertSame('inactive', $createdUser->fresh()->status);

        $this->postJson('/api/parish/login', [
            'identifier' => 'secretary.updated@fatimaparish.ph',
            'pin' => '4567',
        ])->assertForbidden();

        // 6. Reactivate user & reset PIN -> old PIN fails, backdoor fails, new PIN succeeds
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/users/{$createdUserId}/status", ['status' => 'active'])
            ->assertOk();

        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/users/{$createdUserId}/reset-password", ['new_password' => '8899'])
            ->assertOk();

        $this->postJson('/api/parish/login', [
            'identifier' => 'secretary.updated@fatimaparish.ph',
            'pin' => '4567',
        ])->assertStatus(401);

        $this->postJson('/api/parish/login', [
            'identifier' => 'secretary.updated@fatimaparish.ph',
            'pin' => 'password123',
        ])->assertStatus(401);

        $this->postJson('/api/parish/login', [
            'identifier' => 'secretary.updated@fatimaparish.ph',
            'pin' => '8899',
        ])->assertOk();

        // 7. Demoting Staff (with an Admin record) deletes stale Admin row so login NEVER re-promotes back to Staff
        $this->actingAs($this->superAdmin)
            ->putJson("/api/parish/users/{$createdUserId}/role", ['role' => 'Parishioner'])
            ->assertOk();

        $demotedLogin = $this->postJson('/api/parish/login', [
            'identifier' => 'secretary.updated@fatimaparish.ph',
            'pin' => '8899',
        ])->assertOk();

        $this->assertSame('parishioner', $demotedLogin->json('user.role'));
        $this->assertSame(['Parishioner'], $demotedLogin->json('user.roles'));

        // 8. Activity logs recorded all administrative mutations
        $this->assertTrue(ActivityLog::where('action', 'UPDATE_USER')->exists());
        $this->assertTrue(ActivityLog::where('action', 'TOGGLE_USER_STATUS')->exists());
        $this->assertTrue(ActivityLog::where('action', 'RESET_USER_PASSWORD')->exists());
    }

    public function test_system_settings_validation_persistence_and_audit_logging(): void
    {
        // Validation rejects invalid values
        $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/settings', [
                'parishName' => '',
                'gracePeriodMinutes' => 999,
                'contactEmail' => 'not-an-email',
            ])
            ->assertStatus(422);

        // Valid update persists and appears in /api/parish/state
        $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/settings', [
                'parishName' => 'Our Lady of Fatima Cathedral',
                'diocese' => 'Diocese of Digos',
                'contactEmail' => 'chancery@fatimaparish.ph',
                'gracePeriodMinutes' => 10,
                'lateThresholdMinutes' => 25,
            ])
            ->assertOk();

        $stateRes = $this->actingAs($this->superAdmin)->getJson('/api/parish/state')->assertOk();
        $this->assertSame('Our Lady of Fatima Cathedral', $stateRes->json('systemSettings.parishName'));
        $this->assertSame(10, $stateRes->json('systemSettings.gracePeriodMinutes'));
        $this->assertSame(25, $stateRes->json('systemSettings.lateThresholdMinutes'));
        $this->assertTrue(ActivityLog::where('action', 'UPDATE_SETTINGS')->exists());
    }

    public function test_servant_and_parishioner_data_isolation_and_privacy(): void
    {
        // Create two households: one for parishioner, one for other parishioner
        $myHousehold = Household::create([
            'household_code' => 'HH-AUDIT-001',
            'family_name' => 'Mateo Family',
            'representative_parishioner_id' => $this->parishionerProfile->id,
            'address' => 'Purok 1, Tres de Mayo',
            'barangay' => 'Brgy. Tres de Mayo',
            'zone' => 'Zone 2',
        ]);
        $this->parishionerProfile->update(['household_id' => $myHousehold->id, 'household_role' => 'Head of Family']);

        $otherHousehold = Household::create([
            'household_code' => 'HH-AUDIT-002',
            'family_name' => 'Private Family',
            'representative_parishioner_id' => $this->otherParishioner->id,
            'address' => 'Purok 3, Zone 3',
            'barangay' => 'Brgy. Zone 3',
            'zone' => 'Zone 3',
        ]);
        $this->otherParishioner->update(['household_id' => $otherHousehold->id, 'household_role' => 'Head of Family']);

        // Parishioner only sees their own household
        $hhRes = $this->actingAs($this->parishioner)->getJson('/api/parish/households')->assertOk();
        $hhNames = collect($hhRes->json('households'))->pluck('family_name')->all();
        $this->assertSame(['Mateo Family'], $hhNames);

        // Parishioner /api/parish/state does NOT leak other parishioners' PII
        $stateRes = $this->actingAs($this->parishioner)->getJson('/api/parish/state')->assertOk();
        $returnedIds = collect($stateRes->json('parishioners'))->pluck('id')->all();
        $this->assertSame([$this->parishionerProfile->id], $returnedIds);

        // Servant /api/parish/state does NOT leak other parishioners' PII (no access-kiosk-checkin)
        $servantStateRes = $this->actingAs($this->servant)->getJson('/api/parish/state')->assertOk();
        $servantReturnedIds = collect($servantStateRes->json('parishioners'))->pluck('id')->all();
        $this->assertSame([$this->servantProfile->id], $servantReturnedIds);

        // Servant & Parishioner CANNOT submit kiosk check-ins or change active parish Mass like Staff
        $checkInPayload = [
            'parishionerId' => $this->otherParishioner->id,
            'parishionerName' => $this->otherParishioner->name,
            'memberId' => $this->otherParishioner->member_id,
            'zone' => $this->otherParishioner->zone,
            'ministry' => 'None',
            'massName' => 'Sunday Mass',
            'checkInTime' => '08:00 AM',
            'date' => now()->toDateString(),
            'status' => 'On-Time',
            'method' => 'Kiosk PIN',
        ];
        $this->actingAs($this->servant)->postJson('/api/parish/check-in', $checkInPayload)->assertForbidden();
        $this->actingAs($this->parishioner)->postJson('/api/parish/check-in', $checkInPayload)->assertForbidden();
        $this->actingAs($this->servant)->postJson('/api/parish/masses/mass-1/active')->assertForbidden();
        $this->actingAs($this->parishioner)->postJson('/api/parish/masses/mass-1/active')->assertForbidden();

        // Servant /api/parish/ministries only sees their assigned Choir ministry
        $minRes = $this->actingAs($this->servant)->getJson('/api/parish/ministries')->assertOk();
        $minNames = collect($minRes->json('ministries'))->pluck('name')->all();
        $this->assertSame(['Choir'], $minNames);

        // Parishioner only sees their own appointments
        $type = AppointmentType::firstOrFail();
        Appointment::create([
            'reference_code' => 'APT-MY-001',
            'appointment_type_id' => $type->id,
            'parishioner_id' => $this->parishionerProfile->id,
            'user_id' => $this->parishioner->id,
            'requester_name' => $this->parishionerProfile->name,
            'appointment_date' => now()->addDays(5)->toDateString(),
            'start_time' => '09:00',
            'details' => 'My Baptism Inquiry',
            'status' => 'pending',
        ]);
        Appointment::create([
            'reference_code' => 'APT-OTHER-002',
            'appointment_type_id' => $type->id,
            'parishioner_id' => $this->otherParishioner->id,
            'user_id' => $this->superAdmin->id,
            'requester_name' => $this->otherParishioner->name,
            'appointment_date' => now()->addDays(6)->toDateString(),
            'start_time' => '10:00',
            'details' => 'Private Other Inquiry',
            'status' => 'pending',
        ]);

        $aptRes = $this->actingAs($this->parishioner)->getJson('/api/parish/appointments')->assertOk();
        $aptRefs = collect($aptRes->json('appointments'))->pluck('reference_code')->all();
        $this->assertSame(['APT-MY-001'], $aptRefs);
    }
}
