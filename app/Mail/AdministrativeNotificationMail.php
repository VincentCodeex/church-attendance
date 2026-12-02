<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class AdministrativeNotificationMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $title;

    public string $messageText;

    public array $details;

    public string $recipientName;

    public function __construct(string $title, string $messageText, array $details = [], string $recipientName = 'Administrator')
    {
        $this->title = $title;
        $this->messageText = $messageText;
        $this->details = $details;
        $this->recipientName = $recipientName;
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            from: new Address(
                config('mail.from.address', 'noreply@fatimaparish.ph'),
                config('mail.from.name', 'Our Lady of Fatima Parish')
            ),
            subject: "[Parish Admin Alert] {$this->title}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.admin-notification',
            text: 'emails.admin-notification-text',
            with: [
                'title' => $this->title,
                'messageText' => $this->messageText,
                'details' => $this->details,
                'recipientName' => $this->recipientName,
            ],
        );
    }
}
