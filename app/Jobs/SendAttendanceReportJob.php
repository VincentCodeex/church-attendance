<?php

namespace App\Jobs;

use App\Mail\DailyAttendanceReportMail;
use App\Mail\MonthlyAttendanceReportMail;
use App\Mail\WeeklyAttendanceReportMail;
use App\Models\AutomationRecipient;
use App\Models\AutomationSetting;
use App\Models\EmailLog;
use App\Models\Notification;
use App\Services\AttendanceReportService;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class SendAttendanceReportJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public array $backoff = [60, 300, 900];

    public int $timeout = 120;

    public int $recipientId;

    public string $reportType; // 'daily', 'weekly', 'monthly'

    public ?string $dateOrPeriod;

    public ?int $emailLogId;

    public function __construct(int $recipientId, string $reportType, ?string $dateOrPeriod = null, ?int $emailLogId = null)
    {
        $this->recipientId = $recipientId;
        $this->reportType = $reportType;
        $this->dateOrPeriod = $dateOrPeriod;
        $this->emailLogId = $emailLogId;
    }

    public function handle(AttendanceReportService $reportService): void
    {
        $recipient = AutomationRecipient::find($this->recipientId);
        if (! $recipient || ! $recipient->is_active) {
            Log::info("SendAttendanceReportJob skipped: Recipient {$this->recipientId} not found or inactive.");
            if ($this->emailLogId) {
                EmailLog::where('id', $this->emailLogId)->update([
                    'status' => 'failed',
                    'error_message' => 'Recipient inactive or removed before execution.',
                ]);
            }

            return;
        }

        $settings = AutomationSetting::instance();
        $targetEmail = $recipient->email;
        $recipientName = $recipient->name;

        // Safe Testing Mode handling
        if ($settings->safe_testing_mode && ! empty($settings->test_email_recipient)) {
            $targetEmail = $settings->test_email_recipient;
            $recipientName = "{$recipient->name} [Safe Testing Mode -> {$targetEmail}]";
        }

        // Validate email address
        if (! filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            $err = "Invalid recipient email address: '{$targetEmail}'";
            Log::error("SendAttendanceReportJob: {$err}");
            $this->recordFailure($err, $recipient, $this->reportType);

            return;
        }

        // Determine ministry filter based on authorization rules:
        // Super Administrator & Church Administrator (coordinator) receive complete report ('All')
        // Ministry Leaders receive reports strictly scoped to their ministry!
        $ministryFilter = null;
        if ($recipient->role_type === 'ministry_leader' || ($recipient->ministry && strcasecmp($recipient->ministry, 'All') !== 0)) {
            $ministryFilter = $recipient->ministry;
        }

        // Duplicate email prevention check:
        // Do not send if an identical report was already sent to this recipient today
        $periodIdentifier = $this->dateOrPeriod ?: Carbon::today('Asia/Manila')->format('Y-m-d');
        $alreadySent = EmailLog::where('recipient_email', $targetEmail)
            ->where('email_type', "{$this->reportType}_report")
            ->where('status', 'sent')
            ->whereDate('sent_at', Carbon::today('Asia/Manila'))
            ->where('metadata->period_identifier', $periodIdentifier)
            ->exists();

        if ($alreadySent && ! $this->emailLogId) {
            Log::info("Duplicate report email prevented: {$this->reportType} already sent to {$targetEmail} for period {$periodIdentifier}");

            return;
        }

        // Generate report data using actual MySQL data
        $reportData = match ($this->reportType) {
            'daily' => $reportService->generateDailyReport($this->dateOrPeriod, $ministryFilter),
            'weekly' => $reportService->generateWeeklyReport(null, null, $ministryFilter),
            'monthly' => $reportService->generateMonthlyReport(null, null, $ministryFilter),
            default => throw new \InvalidArgumentException("Unsupported report type: {$this->reportType}"),
        };

        // Instantiate appropriate Mailable
        $mailable = match ($this->reportType) {
            'daily' => new DailyAttendanceReportMail($reportData, $recipientName),
            'weekly' => new WeeklyAttendanceReportMail($reportData, $recipientName),
            'monthly' => new MonthlyAttendanceReportMail($reportData, $recipientName),
        };

        // Prepare or fetch EmailLog record
        $emailLog = $this->emailLogId ? EmailLog::find($this->emailLogId) : null;
        if (! $emailLog) {
            $emailLog = EmailLog::create([
                'recipient_email' => $targetEmail,
                'recipient_name' => $recipient->name,
                'subject' => $mailable->envelope()->subject,
                'email_type' => "{$this->reportType}_report",
                'ministry' => $ministryFilter ?: 'All',
                'status' => 'queued',
                'metadata' => [
                    'period_identifier' => $periodIdentifier,
                    'ministry_scope' => $ministryFilter ?: 'All',
                    'role_type' => $recipient->role_type,
                    'safe_mode' => (bool) $settings->safe_testing_mode,
                ],
            ]);
            $this->emailLogId = $emailLog->id;
        }

        try {
            // Dispatch email via Laravel Mail
            Mail::to($targetEmail, $recipient->name)->send($mailable);

            // Record success
            $emailLog->update([
                'status' => 'sent',
                'sent_at' => Carbon::now('Asia/Manila'),
                'error_message' => null,
            ]);

            Log::info("Report email dispatched successfully: {$this->reportType} to {$targetEmail}");
        } catch (Throwable $e) {
            $errorMsg = "Failed to send {$this->reportType} email: ".$e->getMessage();
            Log::error($errorMsg, ['exception' => $e]);

            $emailLog->update([
                'status' => 'failed',
                'error_message' => $errorMsg,
            ]);

            // Re-throw so Laravel Queue can handle retries and backoff
            throw $e;
        }
    }

    public function failed(?Throwable $exception): void
    {
        $errorMsg = $exception ? $exception->getMessage() : 'Max queue retry attempts exceeded.';
        Log::critical("SendAttendanceReportJob permanently failed for recipient {$this->recipientId}: {$errorMsg}");

        if ($this->emailLogId) {
            EmailLog::where('id', $this->emailLogId)->update([
                'status' => 'failed',
                'error_message' => "Permanent Failure (3 retries exceeded): {$errorMsg}",
            ]);
        }

        // Create an in-app administrative notification so church administrators see the failure
        Notification::create([
            'title' => 'Email Delivery Failure',
            'message' => "Automated {$this->reportType} report failed to send after {$this->tries} retries: {$errorMsg}",
            'type' => 'error',
            'link' => '/admin',
            'is_read' => false,
        ]);
    }

    protected function recordFailure(string $error, AutomationRecipient $recipient, string $type): void
    {
        EmailLog::create([
            'recipient_email' => $recipient->email,
            'recipient_name' => $recipient->name,
            'subject' => "Automated {$type} Report",
            'email_type' => "{$type}_report",
            'ministry' => $recipient->ministry,
            'status' => 'failed',
            'error_message' => $error,
            'metadata' => ['error' => $error],
        ]);
    }
}
