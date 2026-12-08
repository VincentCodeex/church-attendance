<?php

namespace Tests\Feature;

use App\Actions\Fortify\CreateNewUser;
use App\Models\ActivityLog;
use App\Models\Admin;
use App\Models\Ministry;
use App\Models\Parishioner;
use App\Models\User;
use App\Services\RoleSynchronizationService;
use Database\Seeders\IntegratedParishSeeder;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AutomaticRoleSynchronizationTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected RoleSynchronizationService $syncService;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();

        $this->seed(RbacPermissionSeeder::class);
        $this->seed(IntegratedParishSeeder::class);

        $this->syncService = app(RoleSynchronizationService::class);
        $this->superAdmin = User::where('email', 'fr.larry@fatimaparish.ph')->firstOrFail();
    }

    public function test_exactly_four_canonical_roles_exist_once_after_consolidating_legacy_roles(): void
    {
        // Inject legacy/duplicate roles to simulate pre-consolidation state
        Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);
        Role::firstOrCreate(['name' => 'coordinator', 'guard_name' => 'web']);
        Role::firstOrCreate(['name' => 'User', 'guard_name' => 'web']);
        Role::firstOrCreate(['name' => 'ministry_member', 'guard_name' => 'web']);

        $summary = $this->syncService->reconcileAllAccounts('test_consolidation');

        $roleNames = Role::where('guard_name', 'web')->pluck('name')->sort()->values()->all();
        $this->assertSame(['Parishioner', 'Servant', 'Staff', 'Super Admin'], $roleNames);
        $this->assertCount(4, $summary['roles']);
    }

    public function test_super_admin_and_verified_staff_are_preserved_and_never_downgraded_by_ministry_changes(): void
    {
        $choir = Ministry::where('name', 'Choir')->firstOrFail();

        // Verified parish office staff who is ALSO a registered parishioner
        $staffAdmin = Admin::create([
            'id' => 'admin-test-staff-1',
            'name' => 'Office Secretary Ana',
            'title' => 'Parish Office Secretary',
            'role' => 'Staff',
            'username' => '@ana.office',
            'email' => 'ana.office@gmail.com',
            'pin' => '2233',
            'initials' => 'OA',
            'avatar_color' => 'bg-indigo-600',
        ]);

        $staffParishioner = Parishioner::create([
            'id' => 'par-staff-1',
            'member_id' => 'FAT-2026-801',
            'name' => 'Office Secretary Ana',
            'pin' => '2233',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'ministry' => 'None',
            'email' => 'ana.office@gmail.com',
            'phone' => '09171234801',
            'is_active' => true,
            'join_date' => now()->toDateString(),
        ]);

        $staffUser = User::factory()->create([
            'name' => 'Office Secretary Ana',
            'email' => 'ana.office@gmail.com',
            'role' => 'parishioner',
            'admin_id' => $staffAdmin->id,
            'parishioner_id' => $staffParishioner->id,
            'status' => 'active',
        ]);
        $staffUser->syncRoles(['Parishioner']);

        // Automatic reconciliation detects verified Admin record -> assigns Staff
        $this->syncService->reconcileAllAccounts('test_preserve_privileged');

        $this->superAdmin->refresh();
        $staffUser->refresh();

        $this->assertTrue($this->superAdmin->hasRole('Super Admin'));
        $this->assertSame('super_admin', $this->superAdmin->role);

        $this->assertTrue($staffUser->hasRole('Staff'));
        $this->assertSame('staff', $staffUser->role);

        // Assigning Staff to a ministry and then removing them must NEVER overwrite Staff role
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/ministries/{$choir->id}/members", [
                'parishioner_id' => $staffParishioner->id,
                'role_in_ministry' => 'Member',
            ])
            ->assertOk();

        $staffUser->refresh();
        $this->assertTrue($staffUser->hasRole('Staff'));
        $this->assertSame('staff', $staffUser->role);

        $this->actingAs($this->superAdmin)
            ->deleteJson("/api/parish/ministries/{$choir->id}/members/{$staffParishioner->id}")
            ->assertOk();

        $staffUser->refresh();
        $this->assertTrue($staffUser->hasRole('Staff'));
        $this->assertSame('staff', $staffUser->role);
    }

    public function test_parishioner_automatically_becomes_servant_on_ministry_assignment_and_reverts_when_all_removed(): void
    {
        $choir = Ministry::where('name', 'Choir')->firstOrFail();
        $socom = Ministry::where('name', 'SocCom')->firstOrFail();

        // Register a general parishioner with NO ministry -> must automatically be Parishioner
        $regRes = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Elena Morales',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'ministry' => 'None',
            'pin' => '3456',
            'email' => 'elena.morales.test@gmail.com',
            'phone' => '09171234802',
        ]);
        $regRes->assertOk();

        $parishionerId = $regRes->json('parishioner.id');
        $user = User::where('email', 'elena.morales.test@gmail.com')->firstOrFail();
        $this->assertSame('parishioner', $user->role);
        $this->assertTrue($user->hasRole('Parishioner'));

        // Assign to Choir -> automatically promoted to Servant + audit log recorded
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/ministries/{$choir->id}/members", [
                'parishioner_id' => $parishionerId,
                'role_in_ministry' => 'Soprano',
            ])
            ->assertOk();

        $user->refresh();
        $this->assertSame('servant', $user->role);
        $this->assertTrue($user->hasRole('Servant'));
        $this->assertDatabaseHas('activity_logs', [
            'action' => 'AUTO_ROLE_SYNC',
            'module' => 'Role Synchronization',
        ]);

        // Add second ministry (multi-ministry Servant)
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/ministries/{$socom->id}/members", [
                'parishioner_id' => $parishionerId,
                'role_in_ministry' => 'Editor',
            ])
            ->assertOk();

        // Remove from Choir -> still has SocCom, so MUST remain Servant!
        $this->actingAs($this->superAdmin)
            ->deleteJson("/api/parish/ministries/{$choir->id}/members/{$parishionerId}")
            ->assertOk();

        $user->refresh();
        $this->assertSame('servant', $user->role);
        $this->assertTrue($user->hasRole('Servant'));

        // Remove from SocCom (last active ministry) -> automatically reverts to Parishioner!
        $this->actingAs($this->superAdmin)
            ->deleteJson("/api/parish/ministries/{$socom->id}/members/{$parishionerId}")
            ->assertOk();

        $user->refresh();
        $this->assertSame('parishioner', $user->role);
        $this->assertTrue($user->hasRole('Parishioner'));

        // Verify audit trail recorded both transitions
        $syncLogsCount = ActivityLog::where('action', 'AUTO_ROLE_SYNC')
            ->where('description', 'like', '%elena.morales.test@gmail.com%')
            ->count();
        $this->assertGreaterThanOrEqual(2, $syncLogsCount);
    }

    public function test_new_ministry_parishioner_registration_automatically_assigns_servant(): void
    {
        $res = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Miguel Angelo Reyes',
            'zone' => 'Zone 2',
            'gkk' => 'Sta. Cruz',
            'ministry' => 'Altar Server',
            'pin' => '6789',
            'email' => 'miguel.reyes.test@gmail.com',
            'phone' => '09171234803',
        ]);
        $res->assertOk();

        $user = User::where('email', 'miguel.reyes.test@gmail.com')->firstOrFail();
        $this->assertSame('servant', $user->role);
        $this->assertTrue($user->hasRole('Servant'));
    }

    public function test_public_registration_always_assigns_parishioner_and_ignores_privileged_role_input(): void
    {
        $creator = new CreateNewUser;
        $user = $creator->create([
            'name' => 'Public Visitor Account',
            'email' => 'public.visitor@gmail.com',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
            'role' => 'Super Admin', // Attempted privilege escalation must be ignored
        ]);

        $this->assertSame('parishioner', $user->role);
        $this->assertTrue($user->hasRole('Parishioner'));
        $this->assertFalse($user->isSuperAdmin());
        $this->assertFalse($user->isStaff());
    }

    public function test_servant_and_parishioner_cannot_access_protected_staff_or_super_admin_routes(): void
    {
        $servant = User::factory()->create(['role' => 'servant', 'status' => 'active']);
        $servant->syncRoles(['Servant']);

        $parishioner = User::factory()->create(['role' => 'parishioner', 'status' => 'active']);
        $parishioner->syncRoles(['Parishioner']);

        // Servant can access /servant/dashboard & /parishioner/dashboard, NOT /staff or /super-admin
        $this->actingAs($servant)->get('/servant/dashboard')->assertOk();
        $this->actingAs($servant)->get('/parishioner/dashboard')->assertOk();
        $this->actingAs($servant)->get('/staff/dashboard')->assertForbidden();
        $this->actingAs($servant)->get('/super-admin/dashboard')->assertForbidden();
        $this->actingAs($servant)->postJson('/api/parish/roles/sync-all')->assertForbidden();

        // Parishioner can access /parishioner/dashboard, NOT /servant, /staff, or /super-admin
        $this->actingAs($parishioner)->get('/parishioner/dashboard')->assertOk();
        $this->actingAs($parishioner)->get('/servant/dashboard')->assertForbidden();
        $this->actingAs($parishioner)->get('/staff/dashboard')->assertForbidden();
        $this->actingAs($parishioner)->get('/super-admin/dashboard')->assertForbidden();

        // Super Admin can trigger /api/parish/roles/sync-all
        $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/roles/sync-all')
            ->assertOk()
            ->assertJsonPath('success', true);
    }
}
