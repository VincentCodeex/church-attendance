<?php

namespace App\Console\Commands;

use App\Jobs\DispatchScheduledReportsJob;
use App\Models\AutomationSetting;
use Illuminate\Console\Command;

class AttendanceMonthlySummaryCommand extends Command
{
    protected $signature = 'attendance:monthly-summary {--force : Force execution even if disabled}';

    protected $description = 'Generate monthly comprehensive attendance audits and queue reports for church administrators';

    public function handle(): int
    {
        $settings = AutomationSetting::instance();

        if (! $settings->monthly_report_enabled && ! $this->option('force')) {
            $this->warn('Monthly attendance reports are disabled in Automation Settings. Use --force to override.');

            return Command::SUCCESS;
        }

        $this->info('Dispatching monthly attendance report automation...');

        DispatchScheduledReportsJob::dispatch('monthly');

        $this->info('Monthly attendance report jobs have been dispatched to the queue.');

        return Command::SUCCESS;
    }
}
