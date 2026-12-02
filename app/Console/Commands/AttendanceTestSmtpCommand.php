<?php

namespace App\Console\Commands;

use App\Mail\TestAutomationMail;
use App\Models\AutomationSetting;
use App\Models\EmailLog;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;
use Throwable;

class AttendanceTestSmtpCommand extends Command
{
    protected $signature = 'attendance:test-smtp {email? : Destination email address}';

    protected $description = 'Test SMTP configuration, send a test email, and record the result in email logs';

    public function handle(): int
    {
        $settings = AutomationSetting::instance();
        $targetEmail = $this->argument('email')
            ?: $settings->test_email_recipient
            ?: config('mail.from.address', 'fr.larry@fatimaparish.ph');

        $this->info("Testing SMTP configuration to destination: {$targetEmail}");

        $diagnostics = [
            'mailer' => config('mail.default'),
            'host' => config('mail.mailers.smtp.host'),
            'port' => config('mail.mailers.smtp.port'),
            'encryption' => config('mail.mailers.smtp.encryption') ?? 'tls',
            'from_address' => config('mail.from.address'),
            'from_name' => config('mail.from.name'),
        ];

        $emailLog = EmailLog::create([
            'recipient_email' => $targetEmail,
            'recipient_name' => 'Parish Administrator',
            'subject' => 'Sanctuary SMTP Integration & Automation Test',
            'email_type' => 'test_email',
            'status' => 'queued',
            'metadata' => $diagnostics,
        ]);

        try {
            Mail::to($targetEmail)->send(new TestAutomationMail($diagnostics, 'Parish Administrator'));

            $emailLog->update([
                'status' => 'sent',
                'sent_at' => Carbon::now('Asia/Manila'),
                'error_message' => null,
            ]);

            $this->info("SUCCESS: Test email successfully accepted by mail transport for {$targetEmail}.");

            return Command::SUCCESS;
        } catch (Throwable $e) {
            $emailLog->update([
                'status' => 'failed',
                'error_message' => $e->getMessage(),
            ]);

            $this->error('FAILED: Could not send test email: '.$e->getMessage());

            return Command::FAILURE;
        }
    }
}
