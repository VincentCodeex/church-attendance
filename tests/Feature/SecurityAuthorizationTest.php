<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SecurityAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $admin;

    protected User $staff;

    protected User $normalUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RbacPermissionSeeder::class);

        $this->superAdmin = User::factory()->create([
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        $this->superAdmin->assignRole('Super Admin');

        $this->admin = User::factory()->create([
            'role' => 'staff',
            'status' => 'active',
        ]);
        $this->admin->assignRole('Staff');

        $this->staff = User::factory()->create([
            'role' => 'staff',
            'status' => 'active',
        ]);
        $this->staff->assignRole('Staff');

        $this->normalUser = User::factory()->create([
            'role' => 'parishioner',
            'status' => 'active',
        ]);
        $this->normalUser->assignRole('Parishioner');
    }

    public function test_guest_cannot_access_super_admin_dashboard_and_is_redirected()
    {
        $response = $this->get('/super-admin/dashboard');
        $response->assertRedirect(route('login'));
    }

    public function test_guest_cannot_access_admin_dashboard_and_is_redirected()
    {
        $response = $this->get('/admin/dashboard');
        $response->assertRedirect(route('login'));
    }

    public function test_guest_cannot_access_staff_dashboard_and_is_redirected()
    {
        $response = $this->get('/staff/dashboard');
        $response->assertRedirect(route('login'));
    }

    public function test_normal_user_cannot_access_super_admin_dashboard()
    {
        $response = $this->actingAs($this->normalUser)->get('/super-admin/dashboard');
        $response->assertForbidden();
    }

    public function test_normal_user_cannot_access_admin_dashboard()
    {
        $response = $this->actingAs($this->normalUser)->get('/admin/dashboard');
        $response->assertForbidden();
    }

    public function test_normal_user_cannot_access_staff_dashboard()
    {
        $response = $this->actingAs($this->normalUser)->get('/staff/dashboard');
        $response->assertForbidden();
    }

    public function test_staff_cannot_access_super_admin_dashboard()
    {
        $response = $this->actingAs($this->staff)->get('/super-admin/dashboard');
        $response->assertForbidden();
    }

    public function test_staff_cannot_access_admin_dashboard()
    {
        $response = $this->actingAs($this->staff)->get('/admin/dashboard');
        $response->assertForbidden();
    }

    public function test_staff_can_access_staff_dashboard()
    {
        $response = $this->actingAs($this->staff)->get('/staff/dashboard');
        $response->assertOk();
    }

    public function test_admin_cannot_access_super_admin_dashboard()
    {
        $response = $this->actingAs($this->admin)->get('/super-admin/dashboard');
        $response->assertForbidden();
    }

    public function test_admin_can_access_admin_dashboard()
    {
        $response = $this->actingAs($this->superAdmin)->get('/admin/dashboard');
        $response->assertOk();
    }

    public function test_super_admin_can_access_super_admin_dashboard()
    {
        $response = $this->actingAs($this->superAdmin)->get('/super-admin/dashboard');
        $response->assertOk();
    }

    public function test_prevent_url_manipulation_for_management_routes()
    {
        // Normal user trying to access /super-admin/users
        $this->actingAs($this->normalUser)->get('/super-admin/users')->assertForbidden();

        // Normal user trying to access /super-admin/settings
        $this->actingAs($this->normalUser)->get('/super-admin/settings')->assertForbidden();

        // Admin trying to access /super-admin/settings
        $this->actingAs($this->admin)->get('/super-admin/settings')->assertForbidden();

        // Super Admin can access /super-admin/settings
        $this->actingAs($this->superAdmin)->get('/super-admin/settings')->assertOk();

        // Super Admin can access /super-admin/users
        $this->actingAs($this->superAdmin)->get('/super-admin/users')->assertOk();
    }

    public function test_idor_protection_prevents_unauthorized_user_profile_access()
    {
        $otherUser = User::factory()->create(['status' => 'active']);

        // Normal user attempts to edit another user's record
        $response = $this->actingAs($this->normalUser)->get("/users/{$otherUser->id}/edit");
        $response->assertForbidden();

        // Normal user can view/edit their own record
        $response = $this->actingAs($this->normalUser)->get("/users/{$this->normalUser->id}/edit");
        $response->assertOk();

        // Normal user cannot update another user's profile
        $response = $this->actingAs($this->normalUser)->put("/users/{$otherUser->id}", [
            'name' => 'Hacked Name',
        ]);
        $response->assertForbidden();

        // Admin cannot edit Super Admin record
        $response = $this->actingAs($this->admin)->get("/users/{$this->superAdmin->id}/edit");
        $response->assertForbidden();

        // Super Admin can edit any record
        $response = $this->actingAs($this->superAdmin)->get("/users/{$otherUser->id}/edit");
        $response->assertOk();
    }

    public function test_suspended_user_is_blocked_and_session_invalidated()
    {
        $suspendedUser = User::factory()->create([
            'role' => 'staff',
            'status' => 'suspended',
        ]);
        $suspendedUser->assignRole('Staff');

        $response = $this->actingAs($suspendedUser)->get('/staff/dashboard');
        $response->assertForbidden();
        $this->assertGuest();
    }

    public function test_banned_user_is_blocked()
    {
        $bannedUser = User::factory()->create([
            'role' => 'super_admin',
            'status' => 'banned',
        ]);
        $bannedUser->assignRole('Super Admin');

        $response = $this->actingAs($bannedUser)->get('/super-admin/dashboard');
        $response->assertForbidden();
        $this->assertGuest();
    }

    public function test_inactive_user_is_blocked()
    {
        $inactiveUser = User::factory()->create([
            'role' => 'staff',
            'status' => 'inactive',
        ]);
        $inactiveUser->assignRole('Staff');

        $response = $this->actingAs($inactiveUser)->get('/staff/dashboard');
        $response->assertForbidden();
        $this->assertGuest();
    }

    public function test_unauthorized_api_requests_are_rejected()
    {
        // Unauthenticated mass creation attempt via API
        $this->postJson('/api/parish/masses', [
            'name' => 'Unauthorized Mass',
        ])->assertUnauthorized();

        // Normal user attempts to reset database
        $this->actingAs($this->normalUser)
            ->postJson('/api/parish/reset-db')
            ->assertForbidden();

        // Normal user attempts to create admin
        $this->actingAs($this->normalUser)
            ->postJson('/api/parish/admins', [
                'name' => 'Fake Admin',
                'email' => 'fake@parish.org',
                'role' => 'admin',
                'pin' => '1234',
            ])->assertForbidden();
    }

    public function test_unauthenticated_user_accessing_dashboard_flashes_security_notice_and_redirects_to_login()
    {
        $response = $this->get('/dashboard');
        $response->assertRedirect(route('login'));
        $response->assertSessionHas('security_notice');
    }

    public function test_protected_routes_contain_cache_prevention_headers()
    {
        $response = $this->actingAs($this->superAdmin)->get('/super-admin/dashboard');
        $response->assertOk();
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('no-cache', $response->headers->get('Cache-Control'));
        $this->assertEquals('no-cache', $response->headers->get('Pragma'));
    }

    public function test_dashboard_serves_authenticated_user_with_appropriate_role()
    {
        // Super Admin gets super_admin dashboard role
        $this->actingAs($this->superAdmin)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('parish/admin-dashboard')->where('dashboardRole', 'super_admin'));

        // Staff gets staff dashboard role
        $this->actingAs($this->staff)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('parish/admin-dashboard')->where('dashboardRole', 'staff'));

        // Servant gets servant dashboard role
        $servant = User::factory()->create(['role' => 'servant', 'status' => 'active']);
        $servant->assignRole('Servant');
        $this->actingAs($servant)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('parish/admin-dashboard')->where('dashboardRole', 'servant'));

        // Parishioner gets parishioner dashboard role
        $this->actingAs($this->normalUser)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('parish/admin-dashboard')->where('dashboardRole', 'parishioner'));
    }

    public function test_unauthorized_user_receives_403_page_with_role_context()
    {
        $response = $this->actingAs($this->normalUser)->get('/super-admin/dashboard');
        $response->assertStatus(403);
        $response->assertViewIs('errors.403');
        $response->assertViewHas('userRole');
        $response->assertViewHas('message');
    }

    public function test_logging_out_invalidates_session_and_reopening_dashboard_redirects_to_login()
    {
        $this->actingAs($this->admin);

        // Perform web logout
        $logoutResponse = $this->get('/logout');
        $logoutResponse->assertRedirect(route('login'));
        $this->assertGuest();

        // Subsequent attempt to reopen dashboard must redirect to login with security notice
        $dashboardResponse = $this->get('/dashboard');
        $dashboardResponse->assertRedirect(route('login'));
        $dashboardResponse->assertSessionHas('security_notice');
    }

    public function test_api_session_check_endpoint()
    {
        // Unauthenticated session check
        $resGuest = $this->getJson('/api/parish/session-check');
        $resGuest->assertOk();
        $resGuest->assertJson([
            'authenticated' => false,
            'user' => null,
        ]);

        // Authenticated session check
        $resAuth = $this->actingAs($this->admin)->getJson('/api/parish/session-check');
        $resAuth->assertOk();
        $resAuth->assertJson([
            'authenticated' => true,
        ]);
        $this->assertEquals($this->admin->email, $resAuth->json('user.email'));
    }

    public function test_super_admin_can_register_new_parishioner()
    {
        $payload = [
            'name' => 'Maria Santos',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '4321',
            'email' => 'maria.santos@gmail.com',
            'phone' => '09181234567',
        ];

        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', $payload);

        $response->assertOk();
        $response->assertJson(['success' => true]);
        $this->assertDatabaseHas('parishioners', [
            'name' => 'Maria Santos',
            'zone' => 'Zone 1',
            'ministry' => 'Altar Server',
        ]);
        // Registered with active ministry 'Altar Server' -> automatically assigned Servant role
        $this->assertDatabaseHas('users', [
            'email' => 'maria.santos@gmail.com',
            'role' => 'servant',
        ]);
    }

    public function test_admin_can_register_new_parishioner()
    {
        $payload = [
            'name' => 'Juan Dela Cruz',
            'zone' => 'Zone 2',
            'gkk' => 'San Roque, San Roque',
            'ministry' => 'Choir',
            'pin' => '5678',
            'email' => 'juan.delacruz@gmail.com',
            'phone' => '09191234567',
        ];

        $response = $this->actingAs($this->admin)->postJson('/api/parish/parishioners', $payload);

        $response->assertOk();
        $response->assertJson(['success' => true]);
        $this->assertDatabaseHas('parishioners', [
            'name' => 'Juan Dela Cruz',
            'zone' => 'Zone 2',
            'ministry' => 'Choir',
        ]);
    }

    public function test_parishioner_cannot_register_new_parishioner()
    {
        $payload = [
            'name' => 'Unauthorized Member',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
        ];

        $response = $this->actingAs($this->normalUser)->postJson('/api/parish/parishioners', $payload);
        $response->assertStatus(403);
    }

    public function test_guest_cannot_register_new_parishioner()
    {
        $payload = [
            'name' => 'Guest Attempt',
            'zone' => 'Zone 1',
            'ministry' => 'Altar Server',
        ];

        $response = $this->postJson('/api/parish/parishioners', $payload);
        $response->assertStatus(401);
    }

    public function test_registration_requires_all_fields_with_no_blanks()
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => '',
            'zone' => '',
            'gkk' => '',
            'ministry' => '',
            'pin' => '',
            'email' => '',
            'phone' => '',
        ]);

        $response->assertStatus(422);
        // Ministry membership is intentionally optional for general parishioners
        $response->assertJsonValidationErrors(['name', 'zone', 'gkk', 'pin', 'email', 'phone']);
        $response->assertJsonMissingValidationErrors(['ministry']);
    }

    public function test_registration_requires_exactly_4_digit_pin()
    {
        // 3-digit PIN fails
        $res1 = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Test User',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '123',
            'email' => 'valid.pin@gmail.com',
            'phone' => '09171234567',
        ]);
        $res1->assertStatus(422);
        $res1->assertJsonValidationErrors(['pin']);

        // 5-digit PIN fails
        $res2 = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Test User',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '12345',
            'email' => 'valid.pin@gmail.com',
            'phone' => '09171234567',
        ]);
        $res2->assertStatus(422);
        $res2->assertJsonValidationErrors(['pin']);
    }

    public function test_registration_requires_11_digit_phone_starting_with_09()
    {
        // Phone starting with 08 fails
        $res1 = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Test User',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '1234',
            'email' => 'valid.phone@gmail.com',
            'phone' => '08171234567',
        ]);
        $res1->assertStatus(422);
        $res1->assertJsonValidationErrors(['phone']);

        // Phone with 10 digits fails
        $res2 = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Test User',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '1234',
            'email' => 'valid.phone@gmail.com',
            'phone' => '0917123456',
        ]);
        $res2->assertStatus(422);
        $res2->assertJsonValidationErrors(['phone']);
    }

    public function test_registration_requires_valid_gmail_address()
    {
        // Non-Gmail fails
        $res1 = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Test User',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '1234',
            'email' => 'testuser@yahoo.com',
            'phone' => '09171234567',
        ]);
        $res1->assertStatus(422);
        $res1->assertJsonValidationErrors(['email']);

        // Valid @gmail.com succeeds
        $res2 = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Test User',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'pin' => '1234',
            'email' => 'testuser.parish@gmail.com',
            'phone' => '09171234567',
        ]);
        $res2->assertOk();
        $res2->assertJson(['success' => true]);
    }
}
