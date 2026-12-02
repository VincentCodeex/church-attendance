<?php

namespace App\Jobs;

use App\Mail\AdministrativeNotificationMail;
use App\Models\AutomationSetting;
use App\Models\EmailLog;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class SendAdminNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public array $backoff = [60, 300, 900];

    public int $timeout = 120;

    public string $recipientEmail;

    public string $recipientName;

    public string $title;

    public string $messageText;

    public array $details;

    public ?int $emailLogId;

    public function __construct(string $recipientEmail, string $recipientName, string $title, string $messageText, array $details = [], ?int $emailLogId = null)
    {
        $this->recipientEmail = $recipientEmail;
        $this->recipientName = $recipientName;
        $this->title = $title;
        $this->messageText = $messageText;
        $this->details = $details;
        $this->emailLogId = $emailLogId;
    }

    public function handle(): void
    {
        $settings = AutomationSetting::instance();
        $targetEmail = $this->recipientEmail;
        $targetName = $this->recipientName;

        if ($settings->safe_testing_mode && ! empty($settings->test_email_recipient)) {
            $targetEmail = $settings->test_email_recipient;
            $targetName = "{$this->recipientName} [Safe Mode -> {$targetEmail}]";
        }

        if (! filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            Log::error("SendAdminNotificationJob: Invalid email '{$targetEmail}'");

            return;
        }

        $mailable = new AdministrativeNotificationMail($this->title, $this->messageText, $this->details, $targetName);

        $emailLog = $this->emailLogId ? EmailLog::find($this->emailLogId) : null;
        if (! $emailLog) {
            $emailLog = EmailLog::create([
                'recipient_email' => $targetEmail,
                'recipient_name' => $this->recipientName,
                'subject' => $mailable->envelope()->subject,
                'email_type' => 'admin_notification',
                'status' => 'queued',
                'metadata' => $this->details,
            ]);
            $this->emailLogId = $emailLog->id;
        }

        try {
            Mail::to($targetEmail, $this->recipientName)->send($mailable);

            $emailLog->update([
                'status' => 'sent',
                'sent_at' => Carbon::now('Asia/Manila'),
                'error_message' => null,
            ]);

            Log::info("Admin alert sent to {$targetEmail}: {$this->title}");
        } catch (Throwable $e) {
            $errorMsg = 'Failed to send admin notification: '.$e->getMessage();
            Log::error($errorMsg, ['exception' => $e]);

            $emailLog->update([
                'status' => 'failed',
                'error_message' => $errorMsg,
            ]);

            throw $e;
        }
    }

    public function failed(?Throwable $exception): void
    {
        $errorMsg = $exception ? $exception->getMessage() : 'Max retries exceeded.';
        Log::critical("SendAdminNotificationJob permanently failed for {$this->recipientEmail}: {$errorMsg}");

        if ($this->emailLogId) {
            EmailLog::where('id', $this->emailLogId)->update([
                'status' => 'failed',
                'error_message' => "Permanent Failure: {$errorMsg}",
            ]);
        }
    }
}
