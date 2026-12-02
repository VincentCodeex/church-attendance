<?php

namespace App\Mail;

use App\Models\Parishioner;
use App\Models\ParishSetting;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ParishionerEmailVerificationMail extends Mailable
{
    use Queueable, SerializesModels;

    public Parishioner $parishioner;

    public string $verificationUrl;

    public string $verificationCode;

    public string $parishName;

    public function __construct(Parishioner $parishioner, string $verificationUrl, ?string $verificationCode = null)
    {
        $this->parishioner = $parishioner;
        $this->verificationUrl = $verificationUrl;
        $this->verificationCode = $verificationCode ?? ($parishioner->email_verification_token ?: sprintf('%06d', random_int(100000, 999999)));
        $this->parishName = ParishSetting::get('parish_name', config('app.name', 'Our Lady of Fatima Parish'));
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            from: new Address(
                config('mail.from.address', 'noreply@fatimaparish.ph'),
                $this->parishName
            ),
            subject: "Action Required: Verify Your Parishioner Email Address [Code: {$this->verificationCode}] - {$this->parishName}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.parishioner-verification',
            text: 'emails.parishioner-verification-text',
            with: [
                'parishioner' => $this->parishioner,
                'verificationUrl' => $this->verificationUrl,
                'verificationCode' => $this->verificationCode,
                'parishName' => $this->parishName,
            ],
        );
    }
}
