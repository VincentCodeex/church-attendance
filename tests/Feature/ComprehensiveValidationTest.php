<?php

namespace Tests\Feature;

use App\Models\AppointmentType;
use App\Models\Ministry;
use App\Models\Parishioner;
use App\Models\User;
use Database\Seeders\IntegratedParishSeeder;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class ComprehensiveValidationTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $parishionerUser;

    protected Parishioner $parishioner;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        $this->seed(RbacPermissionSeeder::class);
        $this->seed(IntegratedParishSeeder::class);

        $this->superAdmin = User::factory()->create([
            'name' => 'Fr. Hermes Admin',
            'email' => 'admin.validation@fatimaparish.ph',
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        $this->superAdmin->syncRoles(['Super Admin']);

        $this->parishioner = Parishioner::create([
            'id' => 'par-val-1',
            'member_id' => 'FAT-2026-990',
            'name' => 'Elena Gomez',
            'pin' => '4321',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'ministry' => 'None',
            'email' => 'elena.gomez@gmail.com',
            'phone' => '09171234567',
            'barangay' => 'Matti',
            'gender' => 'Female',
            'date_of_birth' => '1992-03-14',
            'civil_status' => 'Single',
            'membership_status' => 'Active',
            'is_active' => true,
            'join_date' => now()->toDateString(),
            'email_verification_status' => 'verified',
            'email_verified_at' => now(),
        ]);

        $this->parishionerUser = User::factory()->create([
            'name' => $this->parishioner->name,
            'email' => $this->parishioner->email,
            'role' => 'parishioner',
            'parishioner_id' => $this->parishioner->id,
            'status' => 'active',
        ]);
        $this->parishionerUser->syncRoles(['Parishioner']);
    }

    public function test_parishioner_registration_rejects_invalid_name_pin_phone_and_future_dob(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Juan123 @#$',
            'zone' => 'Zone 99',
            'gkk' => 'San Isidro',
            'ministry' => 'None',
            'email' => 'invalid-email@yahoo.com',
            'pin' => '12a',
            'phone' => '12345',
            'dateOfBirth' => '2099-01-01',
            'gender' => 'InvalidGender',
            'civilStatus' => 'UnknownStatus',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors([
                'name',
                'zone',
                'email',
                'pin',
                'phone',
                'dateOfBirth',
                'gender',
                'civilStatus',
            ]);
    }

    public function test_parishioner_registration_accepts_valid_inputs_with_filipino_name_and_4_digit_pin(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => '  María Niño De La Cruz, Jr.  ',
            'zone' => 'Zone 2',
            'gkk' => 'Sta. Cruz',
            'ministry' => 'None',
            'email' => 'maria.delacruz@gmail.com',
            'pin' => '2468',
            'phone' => '09181234567',
            'dateOfBirth' => '1994-07-22',
            'gender' => 'Female',
            'civilStatus' => 'Single',
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('parishioners', [
            'name' => 'María Niño De La Cruz, Jr.',
            'pin' => '2468',
            'phone' => '09181234567',
        ]);
    }

    public function test_household_rejects_invalid_family_name_and_phone(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/households', [
            'family_name' => 'Family 12345!!!',
            'zone' => 'Zone 9',
            'contact_number' => '0812345',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['family_name', 'zone', 'contact_number']);
    }

    public function test_appointment_rejects_whitespace_details_past_date_and_invalid_phone(): void
    {
        $type = AppointmentType::first();

        $response = $this->actingAs($this->parishionerUser)->postJson('/api/parish/appointments', [
            'appointment_type_id' => $type->id,
            'appointment_date' => '2020-01-01',
            'start_time' => 'invalid-time',
            'details' => '     ',
            'requester_phone' => '99999',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors([
                'appointment_date',
                'start_time',
                'details',
                'requester_phone',
            ]);
    }

    public function test_announcement_rejects_blank_title_invalid_category_and_expiration_before_publish(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/announcements', [
            'title' => '   ',
            'category' => 'Nonexistent Category',
            'content' => '   ',
            'status' => 'published',
            'published_at' => '2026-12-20 10:00:00',
            'expires_at' => '2026-12-10 10:00:00',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['title', 'category', 'content', 'expires_at']);
    }

    public function test_parish_event_rejects_invalid_time_and_excessive_max_participants(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/events', [
            'title' => '   ',
            'category' => 'Fake Category',
            'event_date' => 'not-a-date',
            'start_time' => '25:99 XX',
            'max_participants' => 999999,
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors([
                'title',
                'category',
                'event_date',
                'start_time',
                'max_participants',
            ]);
    }

    public function test_system_settings_rejects_out_of_range_thresholds_and_invalid_email(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/settings', [
            'parishName' => 'A',
            'diocese' => 'B',
            'gracePeriodMinutes' => 500,
            'lateThresholdMinutes' => 0,
            'contactEmail' => 'not-an-email',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors([
                'parishName',
                'diocese',
                'gracePeriodMinutes',
                'lateThresholdMinutes',
                'contactEmail',
            ]);
    }

    public function test_ministry_rejects_duplicate_and_invalid_names(): void
    {
        Ministry::firstOrCreate(
            ['slug' => 'choir'],
            ['name' => 'Choir', 'is_active' => true]
        );

        $dup = $this->actingAs($this->superAdmin)->postJson('/api/parish/ministries', [
            'name' => 'Choir',
        ]);
        $dup->assertStatus(422)->assertJsonValidationErrors(['name']);

        $bad = $this->actingAs($this->superAdmin)->postJson('/api/parish/ministries', [
            'name' => 'Ministry @@@ 123',
        ]);
        $bad->assertStatus(422)->assertJsonValidationErrors(['name']);
    }

    public function test_admin_creation_enforces_exact_4_digit_pin_and_valid_name(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/users/admin', [
            'name' => 'Admin 999!',
            'email' => 'not-valid',
            'pin' => '123456',
            'role' => 'Staff',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'email', 'pin']);
    }
}
