<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\MassCelebration;
use App\Models\MassMinistrySlot;
use App\Models\MassSlotAssignment;
use App\Models\Parishioner;
use App\Models\User;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ParishionerAbsenceTest extends TestCase
{
    use RefreshDatabase;

    protected User $adminUser;

    protected User $parishionerUser;

    protected Parishioner $parishioner;

    protected MassCelebration $mass;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RbacPermissionSeeder::class);

        $this->adminUser = User::factory()->create([
            'role' => 'staff',
            'status' => 'active',
        ]);
        $this->adminUser->assignRole('Staff');

        $this->parishioner = Parishioner::create([
            'id' => 'par-test-101',
            'member_id' => 'PAR-2026-101',
            'name' => 'Vincent Dela Cruz',
            'phone' => '09123456789',
            'zone' => 'Zone 1',
            'gkk' => 'San Isidro',
            'ministry' => 'Altar Server',
            'is_active' => true,
            'pin' => '1234',
            'join_date' => '2024-01-01',
        ]);

        $this->parishionerUser = User::factory()->create([
            'name' => 'Vincent Dela Cruz',
            'email' => 'vincent@example.com',
            'role' => 'servant',
            'status' => 'active',
            'parishioner_id' => $this->parishioner->id,
        ]);
        $this->parishionerUser->assignRole('Servant');

        $this->mass = MassCelebration::create([
            'id' => 'mass-test-101',
            'name' => 'Sunday Mass',
            'season' => 'Ordinary Time',
            'language' => 'English',
            'date' => now()->addDays(7)->format('Y-m-d'),
            'time' => '08:00 AM',
            'type_badge' => 'SUNDAY',
            'presider' => 'Fr. John Doe',
            'is_completed' => false,
        ]);

        $slot = MassMinistrySlot::create([
            'mass_id' => $this->mass->id,
            'ministry' => 'Altar Server',
            'required_count' => 2,
        ]);

        MassSlotAssignment::create([
            'mass_ministry_slot_id' => $slot->id,
            'parishioner_id' => $this->parishioner->id,
        ]);
    }

    public function test_parishioner_can_report_absence_on_assigned_mass()
    {
        $this->actingAs($this->parishionerUser);

        $response = $this->postJson('/api/parish/attendance/report-absence', [
            'mass_id' => $this->mass->id,
            'reason' => 'Medical / Illness: High fever',
        ]);

        $response->assertOk();
        $response->assertJson(['success' => true]);

        $this->assertDatabaseHas('attendance_records', [
            'parishioner_id' => $this->parishioner->id,
            'mass_id' => $this->mass->id,
            'status' => 'Absent',
            'method' => 'Parishioner Self-Report',
            'notes' => 'Medical / Illness: High fever',
        ]);
    }

    public function test_parishioner_can_revoke_reported_absence()
    {
        $this->actingAs($this->parishionerUser);

        AttendanceRecord::create([
            'id' => 'att-test-abs-1',
            'parishioner_id' => $this->parishioner->id,
            'parishioner_name' => $this->parishioner->name,
            'member_id' => $this->parishioner->member_id,
            'zone' => $this->parishioner->zone,
            'gkk' => $this->parishioner->gkk,
            'ministry' => 'Altar Server',
            'mass_id' => $this->mass->id,
            'mass_name' => $this->mass->name,
            'check_in_time' => 'Declared Absent',
            'date' => $this->mass->date,
            'status' => 'Absent',
            'method' => 'Parishioner Self-Report',
            'notes' => 'Medical / Illness: High fever',
        ]);

        $response = $this->postJson('/api/parish/attendance/revoke-absence', [
            'mass_id' => $this->mass->id,
        ]);

        $response->assertOk();
        $response->assertJson(['success' => true]);

        $this->assertDatabaseMissing('attendance_records', [
            'parishioner_id' => $this->parishioner->id,
            'mass_id' => $this->mass->id,
            'status' => 'Absent',
        ]);
    }

    public function test_admin_can_report_absence_for_parishioner()
    {
        $this->actingAs($this->adminUser);

        $response = $this->postJson('/api/parish/attendance/report-absence', [
            'mass_id' => $this->mass->id,
            'parishioner_id' => $this->parishioner->id,
            'reason' => 'Family Emergency',
        ]);

        $response->assertOk();
        $this->assertDatabaseHas('attendance_records', [
            'parishioner_id' => $this->parishioner->id,
            'mass_id' => $this->mass->id,
            'status' => 'Absent',
            'notes' => 'Family Emergency',
        ]);
    }

    public function test_completed_mass_automatically_records_absences_for_unverified_assigned_members()
    {
        $this->actingAs($this->adminUser);

        // Complete the mass
        $response = $this->postJson("/api/parish/masses/{$this->mass->id}/complete");
        $response->assertOk();

        $this->assertDatabaseHas('attendance_records', [
            'parishioner_id' => $this->parishioner->id,
            'mass_id' => $this->mass->id,
            'status' => 'Absent',
            'method' => 'System Auto',
        ]);
    }
}
