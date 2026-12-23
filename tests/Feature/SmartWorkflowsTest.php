<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Ministry;
use App\Models\Notification;
use App\Models\Parishioner;
use App\Models\User;
use Database\Seeders\IntegratedParishSeeder;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SmartWorkflowsTest extends TestCase
{
    use RefreshDatabase;

    protected User $priestSuperAdmin;

    protected User $nonPriestSuperAdmin;

    protected User $staff;

    protected User $altarServant;

    protected User $choirServant;

    protected User $parishioner;

    protected Parishioner $altarProfile;

    protected Parishioner $choirProfile;

    protected Parishioner $parishionerProfile;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        Storage::fake('public');
        Storage::fake('local');

        $this->seed(RbacPermissionSeeder::class);
        $this->seed(IntegratedParishSeeder::class);

        $this->priestSuperAdmin = User::where('email', 'fr.larry@fatimaparish.ph')->firstOrFail();
        $this->priestSuperAdmin->update([
            'is_parish_priest' => true,
            'can_handle_appointments' => true,
        ]);

        // Second Super Admin who is NOT a Parish Priest and NOT enabled for appointments
        $this->nonPriestSuperAdmin = User::create([
            'name' => 'Tech Super Admin',
            'email' => 'tech.super@fatimaparish.ph',
            'password' => Hash::make('9999'),
            'role' => 'super_admin',
            'status' => 'active',
            'is_parish_priest' => false,
            'can_handle_appointments' => false,
        ]);
        $this->nonPriestSuperAdmin->syncRoles(['Super Admin']);

        $this->staff = User::create([
            'name' => 'Office Staff',
            'email' => 'staff.office@fatimaparish.ph',
            'password' => Hash::make('2025'),
            'role' => 'staff',
            'status' => 'active',
            'is_parish_priest' => false,
            'can_handle_appointments' => true,
        ]);
        $this->staff->syncRoles(['Staff']);

        $altarMinistry = Ministry::firstOrCreate(
            ['name' => 'Altar Server'],
            ['slug' => 'altar-server', 'description' => 'Ministry of Altar Servers', 'is_active' => true]
        );
        $choirMinistry = Ministry::firstOrCreate(
            ['name' => 'Choir'],
            ['slug' => 'choir', 'description' => 'Parish Choir', 'is_active' => true]
        );

        $this->altarProfile = Parishioner::create([
            'id' => 'par-altar-smart',
            'member_id' => 'FAT-2026-701',
            'name' => 'Marco Altar',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario',
            'ministry' => 'Altar Server',
            'pin' => '1111',
            'email' => 'marco.altar@gmail.com',
            'phone' => '09171111111',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
        $this->altarProfile->ministries()->syncWithoutDetaching([$altarMinistry->id => ['is_primary' => true]]);
        $this->altarServant = User::create([
            'name' => 'Marco Altar',
            'email' => 'marco.altar@gmail.com',
            'password' => Hash::make('1111'),
            'role' => 'servant',
            'status' => 'active',
            'parishioner_id' => $this->altarProfile->id,
        ]);
        $this->altarServant->syncRoles(['Servant']);

        $this->choirProfile = Parishioner::create([
            'id' => 'par-choir-smart',
            'member_id' => 'FAT-2026-702',
            'name' => 'Clara Choir',
            'zone' => 'Zone 2',
            'gkk' => 'San Roque',
            'ministry' => 'Choir',
            'pin' => '2222',
            'email' => 'clara.choir@gmail.com',
            'phone' => '09172222222',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
        $this->choirProfile->ministries()->syncWithoutDetaching([$choirMinistry->id => ['is_primary' => true]]);
        $this->choirServant = User::create([
            'name' => 'Clara Choir',
            'email' => 'clara.choir@gmail.com',
            'password' => Hash::make('2222'),
            'role' => 'servant',
            'status' => 'active',
            'parishioner_id' => $this->choirProfile->id,
        ]);
        $this->choirServant->syncRoles(['Servant']);

        $this->parishionerProfile = Parishioner::create([
            'id' => 'par-general-smart',
            'member_id' => 'FAT-2026-703',
            'name' => 'Rosa Parishioner',
            'zone' => 'Zone 3',
            'gkk' => 'San Vicente',
            'ministry' => 'None',
            'pin' => '3333',
            'email' => 'rosa.parishioner@gmail.com',
            'phone' => '09173333333',
            'join_date' => now()->toDateString(),
            'is_active' => true,
        ]);
        $this->parishioner = User::create([
            'name' => 'Rosa Parishioner',
            'email' => 'rosa.parishioner@gmail.com',
            'password' => Hash::make('3333'),
            'role' => 'parishioner',
            'status' => 'active',
            'parishioner_id' => $this->parishionerProfile->id,
        ]);
        $this->parishioner->syncRoles(['Parishioner']);
    }

    public function test_public_bulletin_appears_on_login_page_for_guests_and_hides_expired(): void
    {
        // Staff cannot publish a Public Bulletin
        $this->actingAs($this->staff)->postJson('/api/parish/announcements', [
            'title' => 'Unauthorized Bulletin',
            'category' => 'Holy Mass Announcements',
            'content' => 'Staff trying to post public bulletin.',
            'publication_type' => 'public_bulletin',
            'status' => 'published',
        ])->assertStatus(403);

        // Super Admin publishes an active Public Bulletin
        $res = $this->actingAs($this->priestSuperAdmin)->postJson('/api/parish/announcements', [
            'title' => 'Christmas Mass Schedule',
            'category' => 'Holy Mass Announcements',
            'content' => 'Midnight Mass starts at 10:00 PM on December 24.',
            'publication_type' => 'public_bulletin',
            'status' => 'published',
            'expires_at' => now()->addDays(10)->toDateTimeString(),
        ]);
        $res->assertStatus(201)->assertJsonPath('announcement.publication_type', 'public_bulletin');

        // Also create an expired Public Bulletin (must NOT appear on login page)
        Announcement::create([
            'title' => 'Expired Old Bulletin',
            'category' => 'Parish Activities',
            'content' => 'Old event already finished.',
            'status' => 'published',
            'publication_type' => 'public_bulletin',
            'is_public' => true,
            'audience_type' => 'all',
            'published_at' => now()->subDays(10),
            'expires_at' => now()->subDay(),
            'author_id' => $this->priestSuperAdmin->id,
            'author_name' => $this->priestSuperAdmin->name,
        ]);

        // Logged-out visitor opens /login and sees active bulletin (not expired)
        auth()->logout();
        $this->get('/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('auth/parish-login')
                ->where('publicBulletins', function ($bulletins) {
                    $titles = collect($bulletins)->pluck('title')->all();

                    return in_array('Christmas Mass Schedule', $titles, true)
                        && ! in_array('Expired Old Bulletin', $titles, true);
                })
            );

        // Every logged-in role sees the active Public Bulletin in their feed
        foreach ([$this->parishioner, $this->altarServant, $this->choirServant, $this->staff] as $roleUser) {
            $feed = $this->actingAs($roleUser)->getJson('/api/parish/announcements')->assertOk();
            $titles = collect($feed->json('announcements'))->pluck('title')->all();
            $this->assertContains('Christmas Mass Schedule', $titles);
        }
    }

    public function test_targeted_ministry_announcement_isolates_visibility_and_notifications(): void
    {
        // Staff publishes a targeted announcement strictly for Altar Server ministry
        $create = $this->actingAs($this->staff)->postJson('/api/parish/announcements', [
            'title' => 'Altar Servers Recollection',
            'category' => 'Ministry Meetings',
            'content' => 'Mandatory recollection for Altar Servers on Saturday 8 AM.',
            'publication_type' => 'targeted',
            'audience_type' => 'ministry',
            'target_audiences' => ['Altar Server'],
            'status' => 'published',
        ]);
        $create->assertStatus(201)
            ->assertJsonPath('announcement.is_public', false)
            ->assertJsonPath('announcement.publication_type', 'targeted');
        $announcementId = $create->json('announcement.id');

        // Draft announcement must not appear to any recipient
        $this->actingAs($this->staff)->postJson('/api/parish/announcements', [
            'title' => 'Secret Draft Advisory',
            'category' => 'Parish Activities',
            'content' => 'Not ready for publication.',
            'publication_type' => 'targeted',
            'audience_type' => 'all',
            'status' => 'draft',
        ])->assertStatus(201);

        // Public login page & public bulletin JSON must NOT expose targeted announcement
        auth()->logout();
        $this->get('/login')->assertInertia(fn (Assert $page) => $page
            ->where('publicBulletins', fn ($b) => ! collect($b)->pluck('title')->contains('Altar Servers Recollection'))
        );

        // Altar Server sees the announcement AND received a dedicated notification
        $altarFeed = $this->actingAs($this->altarServant)->getJson('/api/parish/announcements')->assertOk();
        $altarTitles = collect($altarFeed->json('announcements'))->pluck('title')->all();
        $this->assertContains('Altar Servers Recollection', $altarTitles);
        $this->assertNotContains('Secret Draft Advisory', $altarTitles);

        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->altarServant->id,
            'title' => 'Altar Servers Recollection',
            'link' => '/dashboard?portal=announcements',
        ]);

        // Unrelated Choir Servant & General Parishioner do NOT see it and received NO notification
        foreach ([$this->choirServant, $this->parishioner] as $unrelated) {
            $feed = $this->actingAs($unrelated)->getJson('/api/parish/announcements')->assertOk();
            $this->assertNotContains('Altar Servers Recollection', collect($feed->json('announcements'))->pluck('title')->all());
            $this->assertDatabaseMissing('notifications', [
                'user_id' => $unrelated->id,
                'title' => 'Altar Servers Recollection',
            ]);
        }

        // Editing the published announcement updates the existing record & does NOT duplicate notifications
        $this->actingAs($this->staff)->postJson("/api/parish/announcements/{$announcementId}", [
            'title' => 'Altar Servers Recollection (Updated)',
            'content' => 'Updated room to Parish Hall.',
        ])->assertOk();

        $this->assertSame(1, Notification::where('user_id', $this->altarServant->id)->where('dedupe_key', "announcement:{$announcementId}:u{$this->altarServant->id}")->count());
    }

    public function test_smart_appointment_assignment_to_parish_priest_and_conflict_detection(): void
    {
        $type = AppointmentType::firstOrFail();
        $date = now()->addDays(5)->toDateString();

        // 1. Parishioner submits appointment request
        $book = $this->actingAs($this->parishioner)->postJson('/api/parish/appointments', [
            'appointment_type_id' => $type->id,
            'appointment_date' => $date,
            'start_time' => '10:30',
            'purpose' => 'Personal consultation',
            'location' => 'Parish Rectory',
            'details' => 'Would like to meet Fr. Larry for family blessing guidance.',
            'requester_phone' => '09173333333',
        ]);
        $book->assertStatus(201);
        $apptId = $book->json('appointment.id');

        // Staff received new appointment notification
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->staff->id,
            'link' => '/dashboard?portal=appointments',
        ]);

        // 2. Non-priest Super Admin who is NOT enabled for appointments cannot be assigned
        $this->actingAs($this->staff)->postJson("/api/parish/appointments/{$apptId}/assign", [
            'assigned_personnel_id' => $this->nonPriestSuperAdmin->id,
        ])->assertStatus(422);

        // 3. Staff assigns appointment to designated Parish Priest (Fr. Larry)
        $assign = $this->actingAs($this->staff)->postJson("/api/parish/appointments/{$apptId}/assign", [
            'assigned_personnel_id' => $this->priestSuperAdmin->id,
            'location' => 'Parish Rectory / Priest Office',
            'admin_notes' => 'Forwarded to Fr. Larry for consultation.',
        ]);
        $assign->assertOk()
            ->assertJsonPath('appointment.assigned_personnel_id', $this->priestSuperAdmin->id)
            ->assertJsonPath('appointment.assigned_personnel_is_priest', true);

        // 4. Parish Priest receives notification and sees it in assigned_to_me scope
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->priestSuperAdmin->id,
            'dedupe_key' => "apt-assign:{$apptId}:p{$this->priestSuperAdmin->id}",
        ]);

        $priestFeed = $this->actingAs($this->priestSuperAdmin)->getJson('/api/parish/appointments?scope=assigned_to_me')->assertOk();
        $this->assertContains($apptId, collect($priestFeed->json('appointments'))->pluck('id')->all());

        // 5. Conflict detection: another appointment on the exact same date & time cannot be assigned to Fr. Larry
        $secondAppt = Appointment::create([
            'reference_code' => 'APT-2026-9991',
            'appointment_type_id' => $type->id,
            'parishioner_id' => $this->altarProfile->id,
            'user_id' => $this->altarServant->id,
            'requester_name' => $this->altarProfile->name,
            'requester_email' => $this->altarProfile->email,
            'appointment_date' => $date,
            'start_time' => '10:30',
            'end_time' => '11:00',
            'details' => 'Overlapping request.',
            'status' => 'pending',
        ]);

        $this->actingAs($this->staff)->postJson("/api/parish/appointments/{$secondAppt->id}/assign", [
            'assigned_personnel_id' => $this->priestSuperAdmin->id,
        ])->assertStatus(409)->assertJsonPath('conflict', true);

        // 6. Parish Priest approves the appointment -> Parishioner receives status update notification
        $this->actingAs($this->priestSuperAdmin)->postJson("/api/parish/appointments/{$apptId}/review", [
            'status' => 'approved',
            'admin_notes' => 'See you at the Rectory at 10:30 AM.',
        ])->assertOk()->assertJsonPath('appointment.status', 'approved');

        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->parishioner->id,
            'title' => "Appointment Approved: {$type->name}",
            'link' => '/dashboard?portal=appointments',
        ]);
    }

    public function test_unified_parish_calendar_event_targeting_conflict_and_portal_deep_link(): void
    {
        $eventDate = now()->addDays(6)->toDateString();

        // Staff creates a ministry-only event for Altar Server with a cover image
        $cover = UploadedFile::fake()->image('recollection.jpg', 600, 400);
        $create = $this->actingAs($this->staff)->post('/api/parish/events', [
            'title' => 'Altar Server Training Day',
            'category' => 'Ministry Activity',
            'event_date' => $eventDate,
            'start_time' => '09:00 AM',
            'location' => 'Parish Hall',
            'audience_type' => 'ministry',
            'target_audience' => 'Altar Server',
            'image' => $cover,
        ], ['Accept' => 'application/json']);

        $create->assertStatus(201)->assertJsonPath('event.audience_type', 'ministry');
        $this->assertNotEmpty($create->json('event.image_url'));

        // Altar Server sees the event & got notified; Choir Servant does NOT
        $altarCal = $this->actingAs($this->altarServant)->getJson('/api/parish/events')->assertOk();
        $this->assertContains('Altar Server Training Day', collect($altarCal->json('events'))->pluck('title')->all());

        $choirCal = $this->actingAs($this->choirServant)->getJson('/api/parish/events')->assertOk();
        $this->assertNotContains('Altar Server Training Day', collect($choirCal->json('events'))->pluck('title')->all());

        // Overlapping event at same date, time, and location triggers 409 conflict
        $this->actingAs($this->staff)->postJson('/api/parish/events', [
            'title' => 'Conflicting Hall Meeting',
            'category' => 'Parish Meeting',
            'event_date' => $eventDate,
            'start_time' => '09:00 AM',
            'location' => 'Parish Hall',
        ])->assertStatus(409)->assertJsonPath('conflict', true);

        // Deep-link from notification opens exact requested portal on /dashboard
        $this->actingAs($this->parishioner)
            ->get('/dashboard?portal=appointments')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('parish/admin-dashboard')
                ->where('initialPortal', 'appointments')
            );
    }
}
