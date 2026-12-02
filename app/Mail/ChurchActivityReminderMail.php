<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ChurchActivityReminderMail extends Mailable
{
    use Queueable, SerializesModels;

    public array $activity;

    public string $recipientName;

    public string $assignedMinistry;

    public function __construct(array $activity, string $recipientName, string $assignedMinistry = '')
    {
        $this->activity = $activity;
        $this->recipientName = $recipientName;
        $this->assignedMinistry = $assignedMinistry;
    }

    public function envelope(): Envelope
    {
        $massName = $this->activity['name'] ?? 'Church Celebration';
        $date = $this->activity['date_formatted'] ?? ($this->activity['date'] ?? '');
        $time = $this->activity['time'] ?? '';

        return new Envelope(
            from: new Address(
                config('mail.from.address', 'noreply@fatimaparish.ph'),
                config('mail.from.name', 'Our Lady of Fatima Parish')
            ),
            subject: "Liturgical Duty Reminder: {$massName} - {$date} at {$time}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.activity-reminder',
            text: 'emails.activity-reminder-text',
            with: [
                'activity' => $this->activity,
                'recipientName' => $this->recipientName,
                'assignedMinistry' => $this->assignedMinistry,
            ],
        );
    }
}
