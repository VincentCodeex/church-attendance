<?php

namespace App\Console\Commands;

use App\Jobs\DispatchScheduledReportsJob;
use App\Models\AutomationSetting;
use Illuminate\Console\Command;

class AttendanceDailySummaryCommand extends Command
{
    protected $signature = 'attendance:daily-summary {--date= : Custom date (YYYY-MM-DD)} {--force : Force execution even if disabled}';

    protected $description = 'Generate daily attendance summaries and queue email reports for authorized recipients';

    public function handle(): int
    {
        $settings = AutomationSetting::instance();

        if (! $settings->daily_report_enabled && ! $this->option('force')) {
            $this->warn('Daily attendance reports are disabled in Automation Settings. Use --force to override.');

            return Command::SUCCESS;
        }

        $date = $this->option('date');
        $this->info('Dispatching daily attendance report automation'.($date ? " for {$date}" : '').'...');

        // Dispatch background job to orchestrate reports
        DispatchScheduledReportsJob::dispatch('daily', $date);

        $this->info('Daily attendance report jobs have been dispatched to the queue.');

        return Command::SUCCESS;
    }
}
