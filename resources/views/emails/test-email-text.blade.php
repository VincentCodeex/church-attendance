OUR LADY OF FATIMA PARISH - SMTP TEST EMAIL

Dear {{ $recipientName }},

This test email confirms that your Laravel SMTP mail driver and background automation pipeline are functioning normally.

DIAGNOSTICS:
- Mailer Driver: {{ $diagnostics['mailer'] ?? config('mail.default') }}
- SMTP Host: {{ $diagnostics['host'] ?? config('mail.mailers.smtp.host') }}
- SMTP Port: {{ $diagnostics['port'] ?? config('mail.mailers.smtp.port') }}
- Sender: {{ $diagnostics['from_address'] ?? config('mail.from.address') }}
- Server Time: {{ now('Asia/Manila')->format('Y-m-d H:i:s T') }}

Our Lady of Fatima Parish Sanctuary Automation.
