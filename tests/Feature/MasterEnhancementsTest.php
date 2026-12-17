<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\AttendanceRecord;
use App\Models\MassCelebration;
use App\Models\Ministry;
use App\Models\Notification;
use App\Models\Parishioner;
use App\Models\SacramentalRecord;
use App\Models\User;
use App\Services\ParishNotificationService;
use Database\Seeders\IntegratedParishSeeder;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MasterEnhancementsTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $staff;

    protected User $servant;

    protected User $parishionerUser;

    protected Parishioner $servantProfile;

    protected Parishioner $parishionerProfile;

    protected Parishioner $otherProfile;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        Storage::fake('local');

        $this->seed(RbacPermissionSeeder::class);
        $this->seed(IntegratedParishSeeder::class);

        $this->superAdmin = User::where('email', 'fr.larry@fatimaparish.ph')->firstOrFail();

        $this->staff = User::create([
            'name' => 'Maria Staff',
            'email' => 'maria.staff@fatimaparish.ph',
            'password' => Hash::make('2025'),
            'role' => 'staff',
            'status' => 'active',
        ]);
        $this->staff->syncRoles(['Staff']);

        $choir = Ministry::where('name', 'Choir')->firstOrFail();

        $this->servantProfile = Parishioner::create([
            'id' => 'par-servant-master',
            'member_id' => 'FAT-2026-801',
            'name' => 'Jose Santos Reyes',
            'first_name' => 'Jose',
            'middle_name' => 'Santos',
            'last_name' => 'Reyes',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario',
            'ministry' => 'Choir',
            'pin' => '3344',
            'email' => 'jose.reyes@fatimaparish.ph',
            'phone' => '09171112233',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
        $this->servantProfile->ministries()->syncWithoutDetaching([
            $choir->id => ['role_in_ministry' => 'Member', 'is_primary' => true],
        ]);

        $this->servant = User::create([
            'name' => 'Jose Santos Reyes',
            'email' => 'jose.reyes@fatimaparish.ph',
            'password' => Hash::make('3344'),
            'role' => 'servant',
            'status' => 'active',
            'parishioner_id' => $this->servantProfile->id,
        ]);
        $this->servant->syncRoles(['Servant']);

        $this->parishionerProfile = Parishioner::create([
            'id' => 'par-member-master',
            'member_id' => 'FAT-2026-802',
            'name' => 'Ana Dela Cruz',
            'first_name' => 'Ana',
            'last_name' => 'Dela Cruz',
            'zone' => 'Zone 2',
            'gkk' => 'San Roque',
            'ministry' => 'None',
            'pin' => '5566',
            'email' => 'ana.delacruz@fatimaparish.ph',
            'phone' => '09172223344',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);

        $this->parishionerUser = User::create([
            'name' => 'Ana Dela Cruz',
            'email' => 'ana.delacruz@fatimaparish.ph',
            'password' => Hash::make('5566'),
            'role' => 'parishioner',
            'status' => 'active',
            'parishioner_id' => $this->parishionerProfile->id,
        ]);
        $this->parishionerUser->syncRoles(['Parishioner']);

        $this->otherProfile = Parishioner::create([
            'id' => 'par-other-master',
            'member_id' => 'FAT-2026-803',
            'name' => 'Pedro Bautista',
            'first_name' => 'Pedro',
            'last_name' => 'Bautista',
            'zone' => 'Zone 3',
            'gkk' => 'San Vicente',
            'ministry' => 'None',
            'pin' => '7788',
            'email' => 'pedro.bautista@fatimaparish.ph',
            'phone' => '09173334455',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
    }

    public function test_structured_filipino_name_phone_normalization_and_field_validation(): void
    {
        // Reject invalid future DOB and invalid ZIP code
        $invalid = $this->actingAs($this->staff)->postJson('/api/parish/parishioners', [
            'firstName' => 'Juan',
            'lastName' => 'Dela Cruz',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario',
            'pin' => '1234',
            'email' => 'juan.invalid@gmail.com',
            'phone' => '+639171234567',
            'dateOfBirth' => now()->addYear()->toDateString(),
            'zipCode' => '80A2',
        ]);
        $invalid->assertStatus(422);

        // Valid Filipino structured name, +639 phone normalization, no forced N/A
        $res = $this->actingAs($this->staff)->postJson('/api/parish/parishioners', [
            'firstName' => 'Juan',
            'middleName' => 'Santos',
            'lastName' => 'Dela Cruz',
            'nameExtension' => 'Jr.',
            'preferredName' => 'Jun',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario',
            'ministry' => 'None',
            'pin' => '4567',
            'email' => 'juan.delacruz.master@gmail.com',
            'phone' => '+639171234567',
            'dateOfBirth' => '1995-05-15',
            'gender' => 'Male',
            'civilStatus' => 'Single',
            'nationality' => 'Filipino',
            'placeOfBirth' => 'Digos City',
            'occupation' => 'Teacher',
            'houseNumber' => 'Lot 4',
            'street' => 'Rizal Ave',
            'purokSubdivision' => 'Purok 2',
            'barangay' => 'Tres de Mayo',
            'municipalityCity' => 'Digos City',
            'province' => 'Davao del Sur',
            'region' => 'Region XI (Davao Region)',
            'zipCode' => '8002',
            'emergencyContactName' => 'Maria Dela Cruz',
            'emergencyContactPhone' => '+639189998877',
            'emergencyContactRelationship' => 'Mother',
        ]);

        $res->assertOk()->assertJsonPath('success', true);

        $created = Parishioner::where('email', 'juan.delacruz.master@gmail.com')->firstOrFail();
        $this->assertSame('Juan Santos Dela Cruz Jr.', $created->name);
        $this->assertSame('09171234567', $created->phone);
        $this->assertSame('09189998877', $created->emergency_contact_phone);
        $this->assertNotEmpty($created->qr_token);
        $this->assertStringStartsWith('FATQR-', $created->qr_token);
        $this->assertNotNull($created->age);
        $this->assertGreaterThanOrEqual(25, $created->age);

        // Super Admin receives notification about new parishioner registration
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->superAdmin->id,
            'title' => 'New Parishioner Registered: Juan Santos Dela Cruz Jr.',
        ]);
    }

    public function test_duplicate_detection_and_safe_transactional_record_merge(): void
    {
        $dup = Parishioner::create([
            'id' => 'par-dup-record',
            'member_id' => 'FAT-2026-899',
            'name' => 'Ana Dela Cruz',
            'first_name' => 'Ana',
            'last_name' => 'Dela Cruz',
            'date_of_birth' => '1998-06-20',
            'zone' => 'Zone 2',
            'gkk' => 'San Roque',
            'ministry' => 'None',
            'pin' => '9090',
            'email' => 'ana.alt@fatimaparish.ph',
            'phone' => '09172223344',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);

        // Attach historical attendance & sacrament to duplicate so we verify preservation on merge
        $mass = MassCelebration::create([
            'id' => 'mass-merge-1',
            'name' => 'Sunday 8AM Mass',
            'date' => now()->toDateString(),
            'time' => '08:00 AM',
            'presider' => 'Fr. Larry',
            'language' => 'Cebuano',
            'season' => 'Ordinary Time',
            'type_badge' => 'Sunday Mass',
        ]);

        AttendanceRecord::create([
            'id' => 'att-merge-1',
            'parishioner_id' => $dup->id,
            'parishioner_name' => $dup->name,
            'member_id' => $dup->member_id,
            'zone' => $dup->zone,
            'gkk' => $dup->gkk,
            'ministry' => $dup->ministry,
            'mass_id' => $mass->id,
            'mass_name' => $mass->name,
            'check_in_time' => '07:50 AM',
            'date' => now()->toDateString(),
            'status' => 'On-Time',
            'method' => 'Kiosk PIN',
        ]);

        SacramentalRecord::create([
            'parishioner_id' => $dup->id,
            'sacrament_type' => 'Baptism',
            'sacrament_date' => '1999-01-10',
            'church_name' => 'Our Lady of Fatima Parish',
            'verification_status' => 'verified',
        ]);

        // Duplicate detector finds both matching records
        $check = $this->actingAs($this->staff)->postJson('/api/parish/parishioners/check-duplicates', [
            'first_name' => 'Ana',
            'last_name' => 'Dela Cruz',
            'phone' => '+639172223344',
        ]);
        $check->assertOk()->assertJsonPath('has_duplicates', true);
        $this->assertGreaterThanOrEqual(1, count($check->json('matches')));

        // Unauthorized parishioner cannot merge records
        $this->actingAs($this->parishionerUser)->postJson('/api/parish/parishioners/merge', [
            'primary_id' => $this->parishionerProfile->id,
            'duplicate_id' => $dup->id,
        ])->assertStatus(403);

        // Authorized Super Admin safely merges duplicate into primary
        $merge = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners/merge', [
            'primary_id' => $this->parishionerProfile->id,
            'duplicate_id' => $dup->id,
        ]);
        $merge->assertOk()->assertJsonPath('success', true);

        $dup->refresh();
        $this->assertFalse($dup->is_active);
        $this->assertSame($this->parishionerProfile->id, $dup->merged_into_id);

        // Historical attendance and sacramental record were reassigned to primary
        $this->assertDatabaseHas('attendance_records', [
            'parishioner_id' => $this->parishionerProfile->id,
            'mass_id' => $mass->id,
        ]);
        $this->assertDatabaseHas('sacramental_records', [
            'parishioner_id' => $this->parishionerProfile->id,
            'sacrament_type' => 'Baptism',
        ]);
    }

    public function test_sacramental_records_crud_verification_and_privacy_isolation(): void
    {
        // Staff adds a Baptism record with private supporting PDF
        $file = UploadedFile::fake()->create('baptism_cert.pdf', 120, 'application/pdf');
        $store = $this->actingAs($this->staff)->post("/api/parish/parishioners/{$this->parishionerProfile->id}/sacraments", [
            'sacrament_type' => 'Baptism',
            'sacrament_date' => '2001-04-12',
            'church_name' => 'Our Lady of Fatima Parish',
            'certificate_number' => 'BAP-2001-042',
            'document' => $file,
        ], ['Accept' => 'application/json']);

        $store->assertStatus(201)->assertJsonPath('record.sacrament_type', 'Baptism');
        $recordId = $store->json('record.id');

        // Staff verifies the sacramental record
        $verify = $this->actingAs($this->staff)->postJson("/api/parish/sacraments/{$recordId}/verify", [
            'verification_status' => 'verified',
            'notes' => 'Checked against parish register book #12',
        ]);
        $verify->assertOk()->assertJsonPath('record.verification_status', 'verified');

        // Owner parishioner can view their own sacramental records & download document
        $this->actingAs($this->parishionerUser)
            ->getJson("/api/parish/parishioners/{$this->parishionerProfile->id}/sacraments")
            ->assertOk()
            ->assertJsonCount(1, 'records');

        $this->actingAs($this->parishionerUser)
            ->get("/api/parish/sacraments/{$recordId}/document")
            ->assertOk();

        // Privacy isolation: Parishioner CANNOT view another parishioner's sacraments or create/verify
        $this->actingAs($this->parishionerUser)
            ->getJson("/api/parish/parishioners/{$this->otherProfile->id}/sacraments")
            ->assertStatus(403);

        $this->actingAs($this->parishionerUser)
            ->postJson("/api/parish/sacraments/{$recordId}/verify", ['verification_status' => 'rejected'])
            ->assertStatus(403);
    }

    public function test_qr_attendance_check_in_and_duplicate_scan_prevention(): void
    {
        $mass = MassCelebration::create([
            'id' => 'mass-qr-1',
            'name' => 'Sunday 10AM Mass',
            'date' => now()->addDay()->toDateString(),
            'time' => '10:00 AM',
            'presider' => 'Fr. Larry',
            'language' => 'English',
            'season' => 'Ordinary Time',
            'type_badge' => 'Sunday Mass',
        ]);

        // Opaque QR token contains zero PII (no email/phone/name)
        $token = $this->servantProfile->qr_token;
        $this->assertStringStartsWith('FATQR-', $token);
        $this->assertStringNotContainsString('jose', strtolower($token));
        $this->assertStringNotContainsString('0917', $token);

        // First QR scan succeeds
        $first = $this->actingAs($this->staff)->postJson('/api/parish/check-in/qr', [
            'qr_token' => $token,
            'mass_id' => $mass->id,
        ]);
        $first->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('record.method', 'QR Scan');

        // Second QR scan for same mass is blocked as duplicate (409)
        $dup = $this->actingAs($this->staff)->postJson('/api/parish/check-in/qr', [
            'qr_token' => $token,
            'mass_id' => $mass->id,
        ]);
        $dup->assertStatus(409)->assertJsonPath('duplicate', true);

        // Duplicate manual check-in for same mass is also blocked (409)
        $manualDup = $this->actingAs($this->staff)->postJson('/api/parish/check-in', [
            'parishionerId' => $this->servantProfile->id,
            'parishionerName' => $this->servantProfile->name,
            'memberId' => $this->servantProfile->member_id,
            'zone' => $this->servantProfile->zone,
            'gkk' => $this->servantProfile->gkk,
            'ministry' => $this->servantProfile->ministry,
            'massId' => $mass->id,
            'massName' => $mass->name,
            'checkInTime' => '10:05 AM',
            'date' => now()->toDateString(),
            'status' => 'On-Time',
            'method' => 'Kiosk PIN',
        ]);
        $manualDup->assertStatus(409)->assertJsonPath('duplicate', true);

        // Unknown QR token returns 404
        $this->actingAs($this->staff)->postJson('/api/parish/check-in/qr', [
            'qr_token' => 'FATQR-NONEXISTENT99',
            'mass_id' => $mass->id,
        ])->assertStatus(404);
    }

    public function test_notification_center_privacy_deduplication_and_read_all(): void
    {
        $service = app(ParishNotificationService::class);

        // Deduplicated private notification for parishioner
        $service->notifyUser(
            $this->parishionerUser->id,
            'Appointment Approved',
            'Your baptism inquiry is approved.',
            'appointments',
            'success',
            null,
            false,
            null,
            null,
            [],
            'appt-approved-101'
        );
        $service->notifyUser(
            $this->parishionerUser->id,
            'Appointment Approved',
            'Your baptism inquiry is approved.',
            'appointments',
            'success',
            null,
            false,
            null,
            null,
            [],
            'appt-approved-101'
        );

        $this->assertSame(1, Notification::where('user_id', $this->parishionerUser->id)->where('dedupe_key', 'appt-approved-101')->count());

        // Private notification for Servant
        $servantResult = $service->notifyUser(
            $this->servant->id,
            'New Duty Schedule',
            'You are assigned to Sunday Choir.',
            'ministry',
            'event',
            null,
            false,
            null,
            null,
            [],
            'duty-servant-1'
        );
        $servantNotif = $servantResult['notification'];

        // Parishioner cannot see Servant's private notification
        $list = $this->actingAs($this->parishionerUser)->getJson('/api/parish/notifications');
        $list->assertOk();
        $ids = collect($list->json('notifications'))->pluck('id')->all();
        $this->assertNotContains($servantNotif->id, $ids);

        // Parishioner cannot mark Servant's private notification as read
        $this->actingAs($this->parishionerUser)
            ->postJson("/api/parish/notifications/{$servantNotif->id}/read")
            ->assertStatus(403);

        // Parishioner marks all own notifications as read without affecting Servant's
        $this->actingAs($this->parishionerUser)
            ->postJson('/api/parish/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSame(0, Notification::where('user_id', $this->parishionerUser->id)->whereNull('read_at')->count());
        $this->assertNull($servantNotif->fresh()->read_at);
    }

    public function test_appointment_under_review_and_servant_schedule_conflict_detection(): void
    {
        // Appointment under_review + Staff notification on submission
        $type = AppointmentType::firstOrFail();
        $book = $this->actingAs($this->parishionerUser)->postJson('/api/parish/appointments', [
            'appointment_type_id' => $type->id,
            'appointment_date' => now()->addDays(3)->toDateString(),
            'start_time' => '09:30',
            'details' => 'Requesting baptism certificate verification.',
            'requester_phone' => '09172223344',
        ]);
        $book->assertStatus(201);
        $apptId = $book->json('appointment.id');

        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->staff->id,
            'title' => "New Appointment Request: {$type->name}",
        ]);

        // Staff moves appointment to under_review and becomes assigned_staff_id
        $review = $this->actingAs($this->staff)->postJson("/api/parish/appointments/{$apptId}/review", [
            'status' => 'under_review',
            'admin_notes' => 'Checking baptism ledger book.',
        ]);
        $review->assertOk();
        $appt = Appointment::findOrFail($apptId);
        $this->assertSame('under_review', $appt->status);
        $this->assertSame($this->staff->id, $appt->assigned_staff_id);

        // Servant Scheduling Conflict Detection across overlapping Masses
        $date = now()->addDays(4)->toDateString();
        $massA = MassCelebration::create([
            'id' => 'mass-conflict-a',
            'name' => 'Fiesta Mass A',
            'date' => $date,
            'time' => '09:00 AM',
            'presider' => 'Fr. Larry',
            'language' => 'English',
            'season' => 'Ordinary Time',
            'type_badge' => 'Sunday Mass',
        ]);
        $massB = MassCelebration::create([
            'id' => 'mass-conflict-b',
            'name' => 'Fiesta Mass B',
            'date' => $date,
            'time' => '09:00 AM',
            'presider' => 'Fr. Juan',
            'language' => 'Cebuano',
            'season' => 'Ordinary Time',
            'type_badge' => 'Sunday Mass',
        ]);

        // Assign servant to Mass A -> succeeds and notifies servant
        $this->actingAs($this->staff)->putJson("/api/parish/masses/{$massA->id}/assignments", [
            'slots' => [
                ['ministry' => 'Choir', 'requiredCount' => 2, 'assignedMemberIds' => [$this->servantProfile->id]],
            ],
        ])->assertOk();

        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->servant->id,
            'title' => 'New Duty Assignment: Fiesta Mass A',
        ]);

        // Assigning same servant to overlapping Mass B without override -> 409 conflict
        $conflict = $this->actingAs($this->staff)->putJson("/api/parish/masses/{$massB->id}/assignments", [
            'slots' => [
                ['ministry' => 'Choir', 'requiredCount' => 2, 'assignedMemberIds' => [$this->servantProfile->id]],
            ],
        ]);
        $conflict->assertStatus(409)->assertJsonPath('conflict', true);

        // Explicit authorized force_override succeeds
        $this->actingAs($this->staff)->putJson("/api/parish/masses/{$massB->id}/assignments", [
            'slots' => [
                ['ministry' => 'Choir', 'requiredCount' => 2, 'assignedMemberIds' => [$this->servantProfile->id]],
            ],
            'force_override' => true,
        ])->assertOk();
    }
}
