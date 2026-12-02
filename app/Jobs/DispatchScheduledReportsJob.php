<?php

namespace App\Jobs;

use App\Models\AutomationRecipient;
use App\Models\AutomationSetting;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class DispatchScheduledReportsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public string $reportType; // 'daily', 'weekly', 'monthly'

    public ?string $dateOrPeriod;

    public function __construct(string $reportType, ?string $dateOrPeriod = null)
    {
        $this->reportType = $reportType;
        $this->dateOrPeriod = $dateOrPeriod;
    }

    public function handle(): void
    {
        $settings = AutomationSetting::instance();

        // Check if this report schedule is enabled
        $isEnabled = match ($this->reportType) {
            'daily' => $settings->daily_report_enabled,
            'weekly' => $settings->weekly_report_enabled,
            'monthly' => $settings->monthly_report_enabled,
            default => true,
        };

        if (! $isEnabled) {
            Log::info("DispatchScheduledReportsJob: {$this->reportType} reports are disabled in Automation Settings. Skipping.");

            return;
        }

        // Fetch active recipients subscribed to this report type
        $recipientsQuery = AutomationRecipient::active();
        match ($this->reportType) {
            'daily' => $recipientsQuery->where('receive_daily', true),
            'weekly' => $recipientsQuery->where('receive_weekly', true),
            'monthly' => $recipientsQuery->where('receive_monthly', true),
            default => null,
        };

        $recipients = $recipientsQuery->get();

        Log::info("Dispatching scheduled {$this->reportType} reports to {$recipients->count()} authorized recipients.");

        foreach ($recipients as $recipient) {
            // Queue individual job with retries and delay to prevent SMTP throttling
            SendAttendanceReportJob::dispatch(
                $recipient->id,
                $this->reportType,
                $this->dateOrPeriod
            );
        }

        // Update last run timestamp in settings
        $now = Carbon::now('Asia/Manila');
        match ($this->reportType) {
            'daily' => $settings->update(['last_daily_run_at' => $now]),
            'weekly' => $settings->update(['last_weekly_run_at' => $now]),
            'monthly' => $settings->update(['last_monthly_run_at' => $now]),
            default => null,
        };
    }
}
