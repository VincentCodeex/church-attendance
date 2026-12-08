<?php

namespace Tests\Feature;

use App\Jobs\DispatchScheduledReportsJob;
use App\Jobs\SendAttendanceReportJob;
use App\Mail\ChurchActivityReminderMail;
use App\Mail\DailyAttendanceReportMail;
use App\Mail\MonthlyAttendanceReportMail;
use App\Mail\TestAutomationMail;
use App\Mail\WeeklyAttendanceReportMail;
use App\Models\AttendanceRecord;
use App\Models\AutomationRecipient;
use App\Models\EmailLog;
use App\Models\MassCelebration;
use App\Models\MassMinistrySlot;
use App\Models\MassSlotAssignment;
use App\Models\Parishioner;
use App\Models\ParishSetting;
use App\Models\User;
use App\Services\AttendanceReportService;
use Carbon\Carbon;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AutomationSystemTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $regularUser;

    protected Parishioner $parishioner;

    protected MassCelebration $mass;

    protected function setUp(): void
    {
        parent::setUp();

        // Seed roles & permissions
        $this->seed(RbacPermissionSeeder::class);

        // Ensure automation permissions exist
        Permission::findOrCreate('view-automation', 'web');
        Permission::findOrCreate('manage-automation', 'web');

        $superAdminRole = Role::findByName('Super Admin', 'web');
        $superAdminRole->givePermissionTo(['view-automation', 'manage-automation']);

        // Fetch or create Super Admin User
        $this->superAdmin = User::where('email', 'fr.larry@fatimaparish.ph')->first()
            ?: User::factory()->create([
                'name' => "Fr. Hermes 'Larry' Sabud, SM",
                'email' => 'fr.larry@fatimaparish.ph',
                'role' => 'super_admin',
                'status' => 'active',
            ]);
        $this->superAdmin->syncRoles(['Super Admin']);

        // Create Regular Non-Admin User
        $this->regularUser = User::factory()->create([
            'name' => 'Ordinary Parish Member',
            'email' => 'member@example.com',
            'role' => 'parishioner',
            'status' => 'active',
        ]);
        $this->regularUser->syncRoles(['Parishioner']);

        // Seed test parishioner
        $this->parishioner = Parishioner::create([
            'id' => 'par-test-1',
            'member_id' => 'FAT-TEST-001',
            'name' => 'Vincent Anthony P. Dela Cruz',
            'pin' => '1119',
            'zone' => 'Zone 5',
            'gkk' => 'San Vicente Ferrer, USA',
            'ministry' => 'Altar Server',
            'email' => 'vincent@example.com',
            'phone' => '09381540774',
            'is_active' => true,
            'join_date' => '2026-09-14',
        ]);

        // Seed test mass celebration
        $this->mass = MassCelebration::create([
            'id' => 'mass-test-1',
            'name' => 'Sunday Mass',
            'season' => '24th Sunday in Ordinary Time',
            'date' => Carbon::today('Asia/Manila')->format('Y-m-d'),
            'time' => '4:30 PM',
            'presider' => 'Fr. John Guo, SM',
            'language' => 'Cebuano',
            'type_badge' => 'YOUTH MASS',
            'is_active' => true,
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

        // Seed parish settings
        ParishSetting::set('parish_name', 'Our Lady of Fatima Parish');
        ParishSetting::set('diocese', 'Diocese of Digos');
        ParishSetting::set('liturgical_season', 'Ordinary Time');
    }

    public function test_attendance_report_service_generates_accurate_daily_report(): void
    {
        // Record attendance
        AttendanceRecord::create([
            'id' => 'att-test-1',
            'parishioner_id' => $this->parishioner->id,
            'parishioner_name' => $this->parishioner->name,
            'member_id' => $this->parishioner->member_id,
            'zone' => $this->parishioner->zone,
            'ministry' => 'Altar Server',
            'mass_id' => $this->mass->id,
            'mass_name' => $this->mass->name,
            'check_in_time' => '4:15 PM',
            'date' => Carbon::today('Asia/Manila')->format('Y-m-d'),
            'status' => 'On-Time',
            'method' => 'Kiosk PIN',
        ]);

        $service = app(AttendanceReportService::class);
        $report = $service->generateDailyReport(Carbon::today('Asia/Manila')->format('Y-m-d'));

        $this->assertEquals('daily', $report['type']);
        $this->assertEquals('Our Lady of Fatima Parish', $report['parish']['name']);
        $this->assertEquals(1, $report['summary']['total_present']);
        $this->assertEquals(1, $report['summary']['on_time_count']);
        $this->assertEquals(100.0, $report['summary']['attendance_percentage']);
        $this->assertNotEmpty($report['ministry_breakdown']);
    }

    public function test_attendance_report_service_detects_incomplete_attendance_records(): void
    {
        // Mass has an assignment for $this->parishioner, but no attendance is recorded
        $service = app(AttendanceReportService::class);
        $report = $service->generateDailyReport(Carbon::today('Asia/Manila')->format('Y-m-d'));

        $this->assertEquals(0, $report['summary']['total_present']);
        $this->assertEquals(1, $report['summary']['incomplete_count']);
        $this->assertCount(1, $report['incomplete_records']);
        $this->assertEquals($this->parishioner->name, $report['incomplete_records'][0]['parishioner_name']);
    }

    public function test_attendance_report_service_generates_weekly_and_monthly_reports(): void
    {
        $service = app(AttendanceReportService::class);

        $weekly = $service->generateWeeklyReport();
        $this->assertEquals('weekly', $weekly['type']);
        $this->assertArrayHasKey('ministry_comparison', $weekly);
        $this->assertArrayHasKey('highest_attendance', $weekly);
        $this->assertArrayHasKey('low_attendance', $weekly);

        $monthly = $service->generateMonthlyReport();
        $this->assertEquals('monthly', $monthly['type']);
        $this->assertArrayHasKey('ministry_performance', $monthly);
    }

    public function test_ministry_scoped_report_filters_records_for_ministry_leaders(): void
    {
        // Add another parishioner from Choir
        $choirMember = Parishioner::create([
            'id' => 'par-choir-1',
            'member_id' => 'FAT-TEST-002',
            'name' => 'Choir Singer',
            'pin' => '2222',
            'zone' => 'Zone 2',
            'ministry' => 'Choir',
            'email' => 'choir@example.com',
            'is_active' => true,
            'join_date' => '2026-09-14',
        ]);

        $service = app(AttendanceReportService::class);

        // Filter only Altar Server
        $altarReport = $service->generateDailyReport(null, 'Altar Server');
        $this->assertEquals('Altar Server', $altarReport['ministry_scope']);
        $this->assertEquals(1, $altarReport['summary']['total_registered']);

        // Filter Choir
        $choirReport = $service->generateDailyReport(null, 'Choir');
        $this->assertEquals('Choir', $choirReport['ministry_scope']);
        $this->assertEquals(1, $choirReport['summary']['total_registered']);
    }

    public function test_mailables_render_html_and_plain_text_without_errors(): void
    {
        $service = app(AttendanceReportService::class);
        $dailyData = $service->generateDailyReport();
        $weeklyData = $service->generateWeeklyReport();
        $monthlyData = $service->generateMonthlyReport();

        $dailyMail = new DailyAttendanceReportMail($dailyData, 'Fr. Larry');
        $this->assertNotEmpty($dailyMail->render());

        $weeklyMail = new WeeklyAttendanceReportMail($weeklyData, 'Fr. Larry');
        $this->assertNotEmpty($weeklyMail->render());

        $monthlyMail = new MonthlyAttendanceReportMail($monthlyData, 'Fr. Larry');
        $this->assertNotEmpty($monthlyMail->render());

        $reminderMail = new ChurchActivityReminderMail([
            'name' => 'Sunday Mass',
            'season' => 'Ordinary Time',
            'date_formatted' => 'Sunday, Oct 25, 2026',
            'time' => '4:30 PM',
            'presider' => 'Fr. John Guo, SM',
            'language' => 'Cebuano',
        ], 'Vincent', 'Altar Server');
        $this->assertNotEmpty($reminderMail->render());

        $testMail = new TestAutomationMail(['mailer' => 'smtp', 'host' => 'smtp.gmail.com'], 'Fr. Larry');
        $this->assertNotEmpty($testMail->render());
    }

    public function test_send_attendance_report_job_sends_email_and_logs_sent_status(): void
    {
        Mail::fake();

        $recipient = AutomationRecipient::create([
            'user_id' => $this->superAdmin->id,
            'name' => $this->superAdmin->name,
            'email' => $this->superAdmin->email,
            'role_type' => 'super_admin',
            'ministry' => 'All',
            'receive_daily' => true,
            'is_active' => true,
        ]);

        $job = new SendAttendanceReportJob($recipient->id, 'daily');
        app()->call([$job, 'handle']);

        Mail::assertSent(DailyAttendanceReportMail::class, function ($mail) use ($recipient) {
            return $mail->hasTo($recipient->email);
        });

        $this->assertDatabaseHas('email_logs', [
            'recipient_email' => $recipient->email,
            'email_type' => 'daily_report',
            'status' => 'sent',
        ]);
    }

    public function test_duplicate_email_prevention_prevents_duplicate_sends_in_same_cycle(): void
    {
        Mail::fake();

        $recipient = AutomationRecipient::create([
            'user_id' => $this->superAdmin->id,
            'name' => $this->superAdmin->name,
            'email' => $this->superAdmin->email,
            'role_type' => 'super_admin',
            'ministry' => 'All',
            'receive_daily' => true,
            'is_active' => true,
        ]);

        $todayStr = Carbon::today('Asia/Manila')->format('Y-m-d');

        // Log already sent
        EmailLog::create([
            'recipient_email' => $recipient->email,
            'recipient_name' => $recipient->name,
            'subject' => 'Daily Attendance Report',
            'email_type' => 'daily_report',
            'status' => 'sent',
            'sent_at' => Carbon::now('Asia/Manila'),
            'metadata' => ['period_identifier' => $todayStr],
        ]);

        $job = new SendAttendanceReportJob($recipient->id, 'daily', $todayStr);
        app()->call([$job, 'handle']);

        // Should NOT send duplicate
        Mail::assertNothingSent();
    }

    public function test_dispatch_scheduled_reports_job_queues_jobs_for_subscribed_recipients(): void
    {
        Queue::fake();

        AutomationRecipient::create([
            'name' => 'Super Admin',
            'email' => 'admin@fatima.ph',
            'role_type' => 'super_admin',
            'ministry' => 'All',
            'receive_daily' => true,
            'is_active' => true,
        ]);

        AutomationRecipient::create([
            'name' => 'Choir Leader',
            'email' => 'choir-leader@fatima.ph',
            'role_type' => 'ministry_leader',
            'ministry' => 'Choir',
            'receive_daily' => false,
            'receive_weekly' => true,
            'is_active' => true,
        ]);

        $job = new DispatchScheduledReportsJob('daily');
        $job->handle();

        Queue::assertPushed(SendAttendanceReportJob::class, 1);
    }

    public function test_artisan_commands_execute_successfully(): void
    {
        Queue::fake();

        $this->artisan('attendance:daily-summary --force')->assertSuccessful();
        $this->artisan('attendance:weekly-summary --force')->assertSuccessful();
        $this->artisan('attendance:monthly-summary --force')->assertSuccessful();
        $this->artisan('attendance:activity-reminders --force')->assertSuccessful();
    }

    public function test_automation_api_overview_requires_admin_authorization(): void
    {
        // Unauthenticated request
        $response = $this->getJson('/api/parish/automation/overview');
        $response->assertStatus(401);

        // Regular non-admin user
        $response = $this->actingAs($this->regularUser)->getJson('/api/parish/automation/overview');
        $response->assertStatus(403);

        // Super Admin user
        $response = $this->actingAs($this->superAdmin)->getJson('/api/parish/automation/overview');
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'status',
            'overall_status',
            'schedules',
            'counters',
            'smtp',
            'settings',
            'server_time',
        ]);
    }

    public function test_automation_api_recipients_crud(): void
    {
        // List recipients
        $response = $this->actingAs($this->superAdmin)->getJson('/api/parish/automation/recipients');
        $response->assertStatus(200);

        // Store new recipient
        $storeResponse = $this->actingAs($this->superAdmin)->postJson('/api/parish/automation/recipients', [
            'name' => 'Maria Santos',
            'email' => 'maria@fatima.ph',
            'role_type' => 'coordinator',
            'ministry' => 'All',
            'receive_daily' => true,
            'receive_weekly' => true,
            'receive_monthly' => true,
            'receive_reminders' => true,
            'receive_admin_alerts' => true,
            'is_active' => true,
        ]);
        $storeResponse->assertStatus(200);
        $recipientId = $storeResponse->json('recipient.id');

        // Update recipient
        $updateResponse = $this->actingAs($this->superAdmin)->putJson("/api/parish/automation/recipients/{$recipientId}", [
            'name' => 'Maria Santos Updated',
            'email' => 'maria@fatima.ph',
            'role_type' => 'coordinator',
            'ministry' => 'All',
            'receive_daily' => false,
            'receive_weekly' => true,
            'receive_monthly' => true,
            'receive_reminders' => true,
            'receive_admin_alerts' => true,
            'is_active' => true,
        ]);
        $updateResponse->assertStatus(200);
        $this->assertEquals('Maria Santos Updated', $updateResponse->json('recipient.name'));

        // Delete recipient
        $deleteResponse = $this->actingAs($this->superAdmin)->deleteJson("/api/parish/automation/recipients/{$recipientId}");
        $deleteResponse->assertStatus(200);
        $this->assertDatabaseMissing('automation_recipients', ['id' => $recipientId]);
    }

    public function test_automation_api_manual_trigger_and_test_email(): void
    {
        Queue::fake();
        Mail::fake();

        // Trigger Daily Report
        $triggerResponse = $this->actingAs($this->superAdmin)->postJson('/api/parish/automation/trigger-report', [
            'report_type' => 'daily',
        ]);
        $triggerResponse->assertStatus(200);
        Queue::assertPushed(DispatchScheduledReportsJob::class);

        // Send Test Email
        $testEmailResponse = $this->actingAs($this->superAdmin)->postJson('/api/parish/automation/test-email', [
            'email' => 'test-destination@example.com',
        ]);
        $testEmailResponse->assertStatus(200);
        Mail::assertSent(TestAutomationMail::class, function ($mail) {
            return $mail->hasTo('test-destination@example.com');
        });
    }

    public function test_super_admin_can_update_smtp_configuration(): void
    {
        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/automation/smtp-config', [
            'mailer' => 'log',
            'host' => 'smtp.gmail.com',
            'port' => 587,
            'encryption' => 'tls',
            'username' => 'testparish@gmail.com',
            'from_address' => 'testparish@gmail.com',
            'from_name' => 'Our Lady of Fatima Parish',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
            ]);
    }
}
