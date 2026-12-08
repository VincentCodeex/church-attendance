<?php

namespace App\Mail;

use App\Models\ParishSetting;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ParishCommunityNotificationMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $parishName;

    public function __construct(
        public string $title,
        public string $bodyText,
        public string $category = 'Parish Update',
        public ?string $actionUrl = null,
        public ?string $actionLabel = null,
        public array $details = [],
    ) {
        $this->parishName = ParishSetting::get('parish_name', config('app.name', 'Our Lady of Fatima Parish'));
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            from: new Address(
                (string) config('mail.from.address', 'noreply@fatimaparish.ph'),
                $this->parishName
            ),
            subject: "[{$this->category}] {$this->title} - {$this->parishName}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.parish-notification',
            with: [
                'parishName' => $this->parishName,
                'title' => $this->title,
                'bodyText' => $this->bodyText,
                'category' => $this->category,
                'actionUrl' => $this->actionUrl,
                'actionLabel' => $this->actionLabel,
                'details' => $this->details,
            ],
        );
    }
}
