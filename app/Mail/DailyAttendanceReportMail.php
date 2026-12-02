<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class DailyAttendanceReportMail extends Mailable
{
    use Queueable, SerializesModels;

    public array $report;

    public string $recipientName;

    public function __construct(array $report, string $recipientName = 'Parish Administrator')
    {
        $this->report = $report;
        $this->recipientName = $recipientName;
    }

    public function envelope(): Envelope
    {
        $parish = $this->report['parish']['name'] ?? 'Our Lady of Fatima Parish';
        $date = $this->report['period']['formatted'] ?? date('Y-m-d');
        $scope = $this->report['ministry_scope'] ?? 'All Ministries';
        $scopeTag = ($scope !== 'All Ministries') ? " [{$scope}]" : '';

        return new Envelope(
            from: new Address(
                config('mail.from.address', 'noreply@fatimaparish.ph'),
                config('mail.from.name', 'Our Lady of Fatima Parish')
            ),
            subject: "Daily Attendance Report: {$parish}{$scopeTag} - {$date}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.daily-report',
            text: 'emails.daily-report-text',
            with: [
                'report' => $this->report,
                'recipientName' => $this->recipientName,
            ],
        );
    }
}
