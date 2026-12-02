<?php

namespace App\Jobs;

use App\Mail\ChurchActivityReminderMail;
use App\Models\AutomationSetting;
use App\Models\EmailLog;
use App\Models\MassCelebration;
use App\Models\Parishioner;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class SendActivityReminderJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public array $backoff = [60, 300, 900];

    public int $timeout = 120;

    public string $parishionerId;

    public string $massCelebrationId;

    public string $assignedMinistry;

    public ?int $emailLogId;

    public function __construct(string $parishionerId, string $massCelebrationId, string $assignedMinistry = '', ?int $emailLogId = null)
    {
        $this->parishionerId = $parishionerId;
        $this->massCelebrationId = $massCelebrationId;
        $this->assignedMinistry = $assignedMinistry;
        $this->emailLogId = $emailLogId;
    }

    public function handle(): void
    {
        $parishioner = Parishioner::find($this->parishionerId);
        $mass = MassCelebration::find($this->massCelebrationId);

        if (! $parishioner || ! $mass || empty($parishioner->email)) {
            Log::info('SendActivityReminderJob skipped: Parishioner or Mass not found, or parishioner has no email.');

            return;
        }

        $settings = AutomationSetting::instance();
        $targetEmail = $parishioner->email;
        $recipientName = $parishioner->name;

        if ($settings->safe_testing_mode && ! empty($settings->test_email_recipient)) {
            $targetEmail = $settings->test_email_recipient;
            $recipientName = "{$parishioner->name} [Safe Mode -> {$targetEmail}]";
        }

        if (! filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            Log::error("SendActivityReminderJob: Invalid email '{$targetEmail}'");

            return;
        }

        // Prevent duplicate reminder for this mass
        $alreadySent = EmailLog::where('recipient_email', $targetEmail)
            ->where('email_type', 'activity_reminder')
            ->where('status', 'sent')
            ->where('metadata->mass_id', $mass->id)
            ->exists();

        if ($alreadySent && ! $this->emailLogId) {
            Log::info("Duplicate activity reminder prevented for {$targetEmail} on mass {$mass->id}");

            return;
        }

        $activityData = [
            'id' => $mass->id,
            'name' => $mass->name,
            'season' => $mass->season,
            'date' => $mass->date ? $mass->date->format('Y-m-d') : '',
            'date_formatted' => $mass->date ? $mass->date->format('l, F j, Y') : '',
            'time' => $mass->time,
            'presider' => $mass->presider,
            'language' => $mass->language,
        ];

        $mailable = new ChurchActivityReminderMail($activityData, $recipientName, $this->assignedMinistry);

        $emailLog = $this->emailLogId ? EmailLog::find($this->emailLogId) : null;
        if (! $emailLog) {
            $emailLog = EmailLog::create([
                'recipient_email' => $targetEmail,
                'recipient_name' => $parishioner->name,
                'subject' => $mailable->envelope()->subject,
                'email_type' => 'activity_reminder',
                'ministry' => $this->assignedMinistry,
                'status' => 'queued',
                'metadata' => [
                    'mass_id' => $mass->id,
                    'parishioner_id' => $parishioner->id,
                ],
            ]);
            $this->emailLogId = $emailLog->id;
        }

        try {
            Mail::to($targetEmail, $parishioner->name)->send($mailable);

            $emailLog->update([
                'status' => 'sent',
                'sent_at' => Carbon::now('Asia/Manila'),
                'error_message' => null,
            ]);

            Log::info("Activity reminder dispatched to {$targetEmail} for mass {$mass->id}");
        } catch (Throwable $e) {
            $errorMsg = 'Failed to send activity reminder: '.$e->getMessage();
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
        Log::critical("SendActivityReminderJob permanently failed for parishioner {$this->parishionerId}: {$errorMsg}");

        if ($this->emailLogId) {
            EmailLog::where('id', $this->emailLogId)->update([
                'status' => 'failed',
                'error_message' => "Permanent Failure (3 retries exceeded): {$errorMsg}",
            ]);
        }
    }
}
