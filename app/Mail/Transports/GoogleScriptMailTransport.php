<?php

namespace App\Mail\Transports;

use Illuminate\Support\Facades\Http;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\MessageConverter;

class GoogleScriptMailTransport extends AbstractTransport
{
    public function __construct(
        protected string $webhookUrl,
        protected string $secretToken = ''
    ) {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        if (trim($this->webhookUrl) === '') {
            throw new TransportException('Google Apps Script webhook URL is not configured (set GOOGLE_SCRIPT_MAIL_URL).');
        }

        $email = MessageConverter::toEmail($message->getOriginalMessage());

        $fromList = $email->getFrom();
        $fromName = (! empty($fromList) && $fromList[0]->getName() !== '')
            ? $fromList[0]->getName()
            : (string) config('mail.from.name', 'Our Lady of Fatima Parish');

        $joinAddresses = static fn (array $addresses): string => implode(
            ',',
            array_map(static fn (Address $addr): string => $addr->getAddress(), $addresses)
        );

        $to = $joinAddresses($email->getTo());
        if ($to === '') {
            throw new TransportException('No recipient email address specified.');
        }

        $payload = [
            'token' => $this->secretToken,
            'to' => $to,
            'subject' => (string) ($email->getSubject() ?? ''),
            'htmlBody' => (string) ($email->getHtmlBody() ?? ''),
            'textBody' => (string) ($email->getTextBody() ?? ''),
            'name' => $fromName,
        ];

        $cc = $joinAddresses($email->getCc());
        if ($cc !== '') {
            $payload['cc'] = $cc;
        }

        $bcc = $joinAddresses($email->getBcc());
        if ($bcc !== '') {
            $payload['bcc'] = $bcc;
        }

        $replyTo = $email->getReplyTo();
        if (! empty($replyTo)) {
            $payload['replyTo'] = $replyTo[0]->getAddress();
        }

        $response = Http::timeout(25)
            ->acceptJson()
            ->post($this->webhookUrl, $payload);

        if ($response->failed()) {
            throw new TransportException(
                'Google Apps Script mail relay failed (HTTP '.$response->status().'): '.substr($response->body(), 0, 300)
            );
        }

        $json = $response->json();
        if (! is_array($json) || ($json['ok'] ?? false) !== true) {
            $err = is_array($json)
                ? (string) ($json['error'] ?? 'Unknown relay response')
                : 'Unexpected non-JSON response (verify Web App access is set to "Anyone")';

            throw new TransportException('Google Apps Script mail relay error: '.$err);
        }
    }

    public function __toString(): string
    {
        return 'google_script';
    }
}
