<?php

namespace App\Mail\Transports;

use Illuminate\Support\Facades\Http;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\MessageConverter;

class BrevoApiTransport extends AbstractTransport
{
    public function __construct(protected string $apiKey)
    {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        if (trim($this->apiKey) === '') {
            throw new TransportException('Brevo API key is not configured (set BREVO_API_KEY in environment variables).');
        }

        $email = MessageConverter::toEmail($message->getOriginalMessage());

        $fromList = $email->getFrom();
        $fromAddress = ! empty($fromList)
            ? $fromList[0]
            : new Address(
                (string) config('mail.from.address', 'noreply@fatimaparish.ph'),
                (string) config('mail.from.name', 'Our Lady of Fatima Parish')
            );

        $mapAddresses = static function (array $addresses): array {
            return array_values(array_map(static function (Address $addr): array {
                $entry = ['email' => $addr->getAddress()];
                if ($addr->getName() !== '') {
                    $entry['name'] = $addr->getName();
                }

                return $entry;
            }, $addresses));
        };

        $sender = ['email' => $fromAddress->getAddress()];
        if ($fromAddress->getName() !== '') {
            $sender['name'] = $fromAddress->getName();
        }

        $payload = [
            'sender' => $sender,
            'to' => $mapAddresses($email->getTo()),
            'subject' => (string) ($email->getSubject() ?? ''),
        ];

        $cc = $mapAddresses($email->getCc());
        if (! empty($cc)) {
            $payload['cc'] = $cc;
        }

        $bcc = $mapAddresses($email->getBcc());
        if (! empty($bcc)) {
            $payload['bcc'] = $bcc;
        }

        $replyTo = $email->getReplyTo();
        if (! empty($replyTo)) {
            $payload['replyTo'] = ['email' => $replyTo[0]->getAddress()];
            if ($replyTo[0]->getName() !== '') {
                $payload['replyTo']['name'] = $replyTo[0]->getName();
            }
        }

        $htmlBody = $email->getHtmlBody();
        if (is_string($htmlBody) && $htmlBody !== '') {
            $payload['htmlContent'] = $htmlBody;
        }

        $textBody = $email->getTextBody();
        if (is_string($textBody) && $textBody !== '') {
            $payload['textContent'] = $textBody;
        }

        $attachments = [];
        foreach ($email->getAttachments() as $attachment) {
            $attachments[] = [
                'name' => $attachment->getFilename() ?: 'attachment',
                'content' => base64_encode($attachment->getBody()),
            ];
        }
        if (! empty($attachments)) {
            $payload['attachment'] = $attachments;
        }

        $response = Http::timeout(20)
            ->withHeaders([
                'api-key' => $this->apiKey,
                'accept' => 'application/json',
            ])
            ->post('https://api.brevo.com/v3/smtp/email', $payload);

        if ($response->failed()) {
            $errMsg = $response->json('message') ?: $response->body();

            throw new TransportException(
                'Brevo HTTPS API delivery failed (HTTP '.$response->status().'): '.$errMsg
            );
        }
    }

    public function __toString(): string
    {
        return 'brevo';
    }
}
