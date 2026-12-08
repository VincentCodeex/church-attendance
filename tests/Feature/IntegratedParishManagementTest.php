<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Household;
use App\Models\Ministry;
use App\Models\Parishioner;
use App\Models\User;
use Database\Seeders\IntegratedParishSeeder;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class IntegratedParishManagementTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $parishionerUserA;

    protected Parishioner $parishionerA;

    protected User $parishionerUserB;

    protected Parishioner $parishionerB;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        Storage::fake('local');
        Storage::fake('public');

        $this->seed(RbacPermissionSeeder::class);
        $this->seed(IntegratedParishSeeder::class);

        $this->superAdmin = User::factory()->create([
            'name' => 'Fr. Hermes Test Admin',
            'email' => 'superadmin.test@fatimaparish.ph',
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        $this->superAdmin->assignRole(['Super Admin', 'super_admin']);

        $this->parishionerA = Parishioner::create([
            'id' => 'par-test-a',
            'member_id' => 'FAT-2026-901',
            'name' => 'Maria Clara Santos',
            'pin' => '1234',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'ministry' => 'None',
            'email' => 'mariaclara.santos@gmail.com',
            'phone' => '09171234501',
            'barangay' => 'Tres de Mayo',
            'gender' => 'Female',
            'date_of_birth' => '1995-05-12',
            'civil_status' => 'Single',
            'membership_status' => 'Active',
            'is_active' => true,
            'join_date' => now()->toDateString(),
            'email_verification_status' => 'verified',
            'email_verified_at' => now(),
        ]);

        $this->parishionerUserA = User::factory()->create([
            'name' => $this->parishionerA->name,
            'email' => $this->parishionerA->email,
            'role' => 'parishioner',
            'parishioner_id' => $this->parishionerA->id,
            'status' => 'active',
        ]);
        $this->parishionerUserA->assignRole(['User', 'parishioner']);

        $this->parishionerB = Parishioner::create([
            'id' => 'par-test-b',
            'member_id' => 'FAT-2026-902',
            'name' => 'Jose Rizal Cruz',
            'pin' => '5678',
            'zone' => 'Zone 2',
            'gkk' => 'Sta. Cruz',
            'ministry' => 'Choir',
            'email' => 'joserizal.cruz@gmail.com',
            'phone' => '09171234502',
            'barangay' => 'San Jose',
            'gender' => 'Male',
            'date_of_birth' => '1988-06-19',
            'civil_status' => 'Married',
            'membership_status' => 'Active',
            'is_active' => true,
            'join_date' => now()->toDateString(),
            'email_verification_status' => 'verified',
            'email_verified_at' => now(),
        ]);

        $this->parishionerUserB = User::factory()->create([
            'name' => $this->parishionerB->name,
            'email' => $this->parishionerB->email,
            'role' => 'parishioner',
            'parishioner_id' => $this->parishionerB->id,
            'status' => 'active',
        ]);
        $this->parishionerUserB->assignRole(['User', 'parishioner']);
    }

    public function test_module_1_register_general_parishioner_without_ministry_and_export_csv(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Juan Dela Cruz',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'ministry' => 'None',
            'pin' => '4321',
            'email' => 'juandelacruz.parish@gmail.com',
            'phone' => '09179998877',
            'dateOfBirth' => '1992-08-20',
            'gender' => 'Male',
            'civilStatus' => 'Married',
            'barangay' => 'Tres de Mayo',
            'address' => 'Purok 3, Tres de Mayo, Digos City',
            'membershipStatus' => 'Active',
            'privacyConsent' => true,
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('parishioner.ministry', 'None')
            ->assertJsonPath('parishioner.barangay', 'Tres de Mayo');

        $this->assertDatabaseHas('parishioners', [
            'email' => 'juandelacruz.parish@gmail.com',
            'ministry' => 'None',
            'barangay' => 'Tres de Mayo',
            'gender' => 'Male',
            'civil_status' => 'Married',
        ]);

        // CSV Export works for admin, forbidden for parishioner
        $this->actingAs($this->superAdmin)
            ->get('/api/parish/parishioners/export')
            ->assertOk();

        $this->actingAs($this->parishionerUserA)
            ->get('/api/parish/parishioners/export')
            ->assertForbidden();
    }

    public function test_module_6_parishioner_can_update_own_profile_with_privacy_consent(): void
    {
        $response = $this->actingAs($this->parishionerUserA)->putJson('/api/parish/my-profile', [
            'phone' => '09181112233',
            'barangay' => 'Zone III',
            'address' => 'Rizal Avenue, Digos City',
            'civilStatus' => 'Married',
            'privacyConsent' => true,
        ]);

        $response->assertOk()->assertJsonPath('success', true);

        $this->parishionerA->refresh();
        $this->assertSame('09181112233', $this->parishionerA->phone);
        $this->assertSame('Zone III', $this->parishionerA->barangay);
        $this->assertNotNull($this->parishionerA->privacy_consent_at);
    }

    public function test_module_2_household_crud_and_parishioner_privacy_isolation(): void
    {
        $createRes = $this->actingAs($this->superAdmin)->postJson('/api/parish/households', [
            'family_name' => 'Santos Family',
            'representative_parishioner_id' => $this->parishionerA->id,
            'address' => 'Purok 1, Brgy. Tres de Mayo',
            'barangay' => 'Tres de Mayo',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'contact_number' => '09171234501',
            'member_ids' => [$this->parishionerA->id],
        ]);

        $createRes->assertStatus(201);
        $householdAId = $createRes->json('household.id');

        $householdB = Household::create([
            'household_code' => 'HH-2026-999',
            'family_name' => 'Cruz Family',
            'representative_parishioner_id' => $this->parishionerB->id,
            'address' => 'Purok 2, Brgy. San Jose',
            'barangay' => 'San Jose',
            'zone' => 'Zone 2',
        ]);
        $this->parishionerB->update(['household_id' => $householdB->id, 'household_role' => 'Head of Family']);

        // Parishioner A must ONLY see Santos Family, NEVER Cruz Family (RA 10173 isolation)
        $listA = $this->actingAs($this->parishionerUserA)->getJson('/api/parish/households');
        $listA->assertOk();
        $idsA = collect($listA->json('households'))->pluck('id')->all();
        $this->assertSame([$householdAId], $idsA);

        // Parishioner A cannot create or delete households
        $this->actingAs($this->parishionerUserA)
            ->postJson('/api/parish/households', ['family_name' => 'Unauthorized Family'])
            ->assertForbidden();

        // Admin CSV export succeeds
        $this->actingAs($this->superAdmin)
            ->get('/api/parish/households/export')
            ->assertOk();
    }

    public function test_module_3_announcements_public_visitor_access_and_private_hiding(): void
    {
        $publicAnn = Announcement::create([
            'title' => 'Sunday Solemnity Mass Schedule',
            'category' => 'Holy Mass Announcements',
            'content' => 'Join us for the 6:00 AM and 8:00 AM Sunday Masses.',
            'status' => 'published',
            'is_public' => true,
            'is_urgent' => true,
            'audience_type' => 'all',
            'published_at' => now()->subHour(),
            'created_by' => $this->superAdmin->id,
        ]);

        $privateAnn = Announcement::create([
            'title' => 'Internal Ministry Coordinator Meeting',
            'category' => 'Ministry Meetings',
            'content' => 'Confidential parish council notes.',
            'status' => 'published',
            'is_public' => false,
            'audience_type' => 'all',
            'published_at' => now()->subHour(),
            'created_by' => $this->superAdmin->id,
        ]);

        // Unauthenticated visitor can view /announcements and /api/public/announcements
        $this->get('/announcements')->assertOk();

        $publicFeed = $this->getJson('/api/public/announcements');
        $publicFeed->assertOk();
        $titles = collect($publicFeed->json('announcements'))->pluck('title')->all();
        $this->assertContains($publicAnn->title, $titles);
        $this->assertNotContains($privateAnn->title, $titles);

        // Authenticated parishioner can mark an announcement as read
        $this->actingAs($this->parishionerUserA)
            ->postJson("/api/parish/announcements/{$publicAnn->id}/read")
            ->assertOk()
            ->assertJsonPath('status', 'success');

        $this->assertDatabaseHas('announcement_reads', [
            'announcement_id' => $publicAnn->id,
            'user_id' => $this->parishionerUserA->id,
        ]);

        // Parishioner cannot create announcements
        $this->actingAs($this->parishionerUserA)
            ->postJson('/api/parish/announcements', [
                'title' => 'Fake Notice',
                'category' => 'Other Important Parish Information',
                'content' => 'Unauthorized',
            ])
            ->assertForbidden();
    }

    public function test_module_4_appointments_prevent_double_booking_and_enforce_idor_privacy(): void
    {
        $type = AppointmentType::first();
        $this->assertNotNull($type);

        $date = now()->addDays(5)->toDateString();
        $doc = UploadedFile::fake()->create('baptism_cert.pdf', 120, 'application/pdf');

        // Parishioner A books a slot with a private supporting document
        $bookA = $this->actingAs($this->parishionerUserA)->post('/api/parish/appointments', [
            'appointment_type_id' => $type->id,
            'appointment_date' => $date,
            'start_time' => '09:00',
            'details' => 'Infant baptism for Baby Gabriel',
            'contact_phone' => '09171234501',
            'document' => $doc,
        ], ['Accept' => 'application/json']);

        $bookA->assertStatus(201)->assertJsonPath('appointment.status', 'pending');
        $appointmentId = $bookA->json('appointment.id');

        // Double booking same date + time + category must be rejected (422)
        $doubleBook = $this->actingAs($this->parishionerUserB)->postJson('/api/parish/appointments', [
            'appointment_type_id' => $type->id,
            'appointment_date' => $date,
            'start_time' => '09:00',
            'details' => 'Conflicting slot request',
        ]);
        $doubleBook->assertStatus(422);

        // Parishioner B MUST NOT see Parishioner A's appointment or download its private document
        $listB = $this->actingAs($this->parishionerUserB)->getJson('/api/parish/appointments');
        $listB->assertOk();
        $this->assertEmpty($listB->json('appointments'));

        $this->actingAs($this->parishionerUserB)
            ->get("/api/parish/appointments/{$appointmentId}/document")
            ->assertForbidden();

        // Owner & Super Admin CAN download the private supporting document
        $this->actingAs($this->parishionerUserA)
            ->get("/api/parish/appointments/{$appointmentId}/document")
            ->assertOk();

        // Super Admin approves appointment -> status changes to approved + in-app notification created
        $reviewRes = $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/appointments/{$appointmentId}/review", [
                'status' => 'approved',
                'admin_notes' => 'Confirmed with Parish Priest.',
            ]);
        $reviewRes->assertOk()->assertJsonPath('appointment.status', 'approved');

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'status' => 'approved',
        ]);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->parishionerUserA->id,
            'category' => 'appointment',
        ]);
    }

    public function test_module_5_parish_events_crud_and_rsvp_registration(): void
    {
        $createRes = $this->actingAs($this->superAdmin)->postJson('/api/parish/events', [
            'title' => 'Parish Youth Recollection 2026',
            'category' => 'Youth Gatherings',
            'description' => 'Annual spiritual recollection for parish youth.',
            'event_date' => now()->addDays(10)->toDateString(),
            'start_time' => '08:00 AM',
            'end_time' => '04:00 PM',
            'location' => 'Fatima Parish Hall',
            'organizer_name' => 'Youth Ministry Council',
            'participating_ministries' => ['Choir', 'SocCom'],
            'allow_registration' => true,
            'max_participants' => 50,
            'is_public' => true,
        ]);

        $createRes->assertStatus(201);
        $eventId = $createRes->json('event.id');

        // Parishioner registers for the event
        $this->actingAs($this->parishionerUserA)
            ->postJson("/api/parish/events/{$eventId}/register")
            ->assertOk();

        $this->assertDatabaseHas('event_registrations', [
            'parish_event_id' => $eventId,
            'user_id' => $this->parishionerUserA->id,
            'status' => 'registered',
        ]);

        // Parishioner cancels registration
        $this->actingAs($this->parishionerUserA)
            ->postJson("/api/parish/events/{$eventId}/cancel-registration")
            ->assertOk();

        $this->assertDatabaseHas('event_registrations', [
            'parish_event_id' => $eventId,
            'user_id' => $this->parishionerUserA->id,
            'status' => 'cancelled',
        ]);
    }

    public function test_module_8_multi_ministry_assignment_and_transfer(): void
    {
        $choir = Ministry::where('name', 'Choir')->firstOrFail();
        $socom = Ministry::where('name', 'SocCom')->firstOrFail();

        // Assign general parishioner A to Choir AND SocCom (multi-ministry)
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/ministries/{$choir->id}/members", [
                'parishioner_id' => $this->parishionerA->id,
                'role_in_ministry' => 'Alto Singer',
                'is_primary' => true,
            ])
            ->assertOk();

        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/ministries/{$socom->id}/members", [
                'parishioner_id' => $this->parishionerA->id,
                'role_in_ministry' => 'Photographer',
                'is_primary' => false,
            ])
            ->assertOk();

        $this->assertSame(2, $this->parishionerA->ministries()->count());

        // Transfer from Choir to Lourdes
        $lourdes = Ministry::where('name', 'Lourdes')->firstOrFail();
        $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/ministries/{$choir->id}/transfer", [
                'parishioner_id' => $this->parishionerA->id,
                'target_ministry_id' => $lourdes->id,
            ])
            ->assertOk();

        $ministryIds = $this->parishionerA->ministries()->pluck('ministries.id')->all();
        $this->assertNotContains($choir->id, $ministryIds);
        $this->assertContains($lourdes->id, $ministryIds);
        $this->assertContains($socom->id, $ministryIds);
    }

    public function test_module_10_parish_analytics_authorized_for_admin_and_blocked_for_parishioner(): void
    {
        $adminRes = $this->actingAs($this->superAdmin)->getJson('/api/parish/analytics/summary');
        $adminRes->assertOk()
            ->assertJsonStructure([
                'status',
                'parishioners' => ['total', 'active', 'by_barangay', 'by_age_group', 'by_gender', 'by_ministry'],
                'households' => ['total_households', 'parishioners_in_households'],
                'appointments' => ['total', 'pending', 'approved', 'by_category'],
                'activities' => ['total_events', 'attendance' => ['total_records', 'on_time']],
            ]);

        // Parishioners cannot access parish-wide analytics or exports
        $this->actingAs($this->parishionerUserA)
            ->getJson('/api/parish/analytics/summary')
            ->assertForbidden();

        $this->actingAs($this->parishionerUserA)
            ->get('/api/parish/analytics/export')
            ->assertForbidden();
    }
}
