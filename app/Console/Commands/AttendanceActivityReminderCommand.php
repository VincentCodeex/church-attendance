<?php

namespace App\Console\Commands;

use App\Jobs\SendActivityReminderJob;
use App\Models\AutomationSetting;
use App\Services\AttendanceReportService;
use Carbon\Carbon;
use Illuminate\Console\Command;

class AttendanceActivityReminderCommand extends Command
{
    protected $signature = 'attendance:activity-reminders {--hours=48 : Lookahead hours} {--force : Force execution even if disabled}';

    protected $description = 'Scan upcoming Mass celebrations and dispatch duty reminders to assigned liturgical ministers';

    public function handle(AttendanceReportService $reportService): int
    {
        $settings = AutomationSetting::instance();

        if (! $settings->activity_reminders_enabled && ! $this->option('force')) {
            $this->warn('Activity reminders are disabled in Automation Settings. Use --force to override.');

            return Command::SUCCESS;
        }

        $hours = (int) $this->option('hours');
        $this->info("Scanning upcoming Mass celebrations within {$hours} hours...");

        $upcoming = $reportService->getUpcomingActivities($hours);
        $totalDispatched = 0;

        foreach ($upcoming as $mass) {
            foreach ($mass['assigned_ministers'] as $minister) {
                if (! empty($minister['email'])) {
                    SendActivityReminderJob::dispatch(
                        $minister['parishioner_id'],
                        $mass['mass_id'],
                        $minister['ministry']
                    );
                    $totalDispatched++;
                }
            }
        }

        $settings->update(['last_reminder_run_at' => Carbon::now('Asia/Manila')]);

        $this->info("Queued {$totalDispatched} activity reminder emails across ".count($upcoming).' celebrations.');

        return Command::SUCCESS;
    }
}
