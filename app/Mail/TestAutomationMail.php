<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class TestAutomationMail extends Mailable
{
    use Queueable, SerializesModels;

    public array $diagnostics;

    public string $recipientName;

    public function __construct(array $diagnostics = [], string $recipientName = 'Parish Administrator')
    {
        $this->diagnostics = $diagnostics;
        $this->recipientName = $recipientName;
    }

    public function envelope(): Envelope
    {
        $parish = config('app.name', 'Our Lady of Fatima Parish');

        return new Envelope(
            from: new Address(
                config('mail.from.address', 'noreply@fatimaparish.ph'),
                config('mail.from.name', 'Our Lady of Fatima Parish')
            ),
            subject: "Sanctuary SMTP Integration & Automation Test: {$parish}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.test-email',
            text: 'emails.test-email-text',
            with: [
                'diagnostics' => $this->diagnostics,
                'recipientName' => $this->recipientName,
            ],
        );
    }
}
