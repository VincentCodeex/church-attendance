<?php

namespace App\Console\Commands;

use App\Jobs\DispatchScheduledReportsJob;
use App\Models\AutomationSetting;
use Illuminate\Console\Command;

class AttendanceWeeklySummaryCommand extends Command
{
    protected $signature = 'attendance:weekly-summary {--force : Force execution even if disabled}';

    protected $description = 'Generate weekly pastoral attendance summaries, member frequency audits, and queue reports';

    public function handle(): int
    {
        $settings = AutomationSetting::instance();

        if (! $settings->weekly_report_enabled && ! $this->option('force')) {
            $this->warn('Weekly attendance reports are disabled in Automation Settings. Use --force to override.');

            return Command::SUCCESS;
        }

        $this->info('Dispatching weekly attendance report automation...');

        DispatchScheduledReportsJob::dispatch('weekly');

        $this->info('Weekly attendance report jobs have been dispatched to the queue.');

        return Command::SUCCESS;
    }
}
