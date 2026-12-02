@extends('emails.layout')

@section('content')
<div style="margin-bottom: 24px;">
    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #16a34a; font-weight: 700;">
        SYSTEM DIAGNOSTICS &bull; INTEGRATION TEST
    </div>
    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 8px 0; font-family: Georgia, serif;">
        SMTP Connection &amp; Email Automation Verified
    </h2>
    <p style="margin: 0; font-size: 14px; color: #64748b;">
        Pax et bonum, <strong>{{ $recipientName }}</strong>. This test email confirms that your Laravel SMTP mail driver and background automation pipeline are functioning normally.
    </p>
</div>

<div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px 20px; border-radius: 4px; margin: 20px 0;">
    <div style="font-weight: 700; color: #166534; font-size: 14px;">
        &bull; SMTP Handshake &amp; Mail Delivery Successful
    </div>
    <div style="font-size: 13px; color: #15803d; margin-top: 4px;">
        The mail server accepted this message. Your parish attendance reports, queue jobs, and scheduled reminders are ready for automated dispatch.
    </div>
</div>

<div style="margin: 24px 0;">
    <h3 style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">
        Configuration Diagnostics
    </h3>
    <table class="data-table">
        <tr>
            <td style="font-weight: 600; width: 180px; color: #475569;">Mailer Driver:</td>
            <td style="font-weight: 700; color: #0f172a;">{{ $diagnostics['mailer'] ?? config('mail.default') }}</td>
        </tr>
        <tr>
            <td style="font-weight: 600; color: #475569;">SMTP Host:</td>
            <td style="color: #0f172a;">{{ $diagnostics['host'] ?? config('mail.mailers.smtp.host') }}</td>
        </tr>
        <tr>
            <td style="font-weight: 600; color: #475569;">SMTP Port:</td>
            <td style="color: #0f172a;">{{ $diagnostics['port'] ?? config('mail.mailers.smtp.port') }}</td>
        </tr>
        <tr>
            <td style="font-weight: 600; color: #475569;">Encryption:</td>
            <td style="color: #0f172a;">{{ $diagnostics['encryption'] ?? (config('mail.mailers.smtp.encryption') ?? 'tls') }}</td>
        </tr>
        <tr>
            <td style="font-weight: 600; color: #475569;">Sender Email:</td>
            <td style="color: #0f172a;">{{ $diagnostics['from_address'] ?? config('mail.from.address') }}</td>
        </tr>
        <tr>
            <td style="font-weight: 600; color: #475569;">Server Time (Asia/Manila):</td>
            <td style="color: #0f172a;">{{ now('Asia/Manila')->format('Y-m-d H:i:s T') }}</td>
        </tr>
        <tr>
            <td style="font-weight: 600; color: #475569;">Queue Connection:</td>
            <td style="color: #0f172a;">{{ config('queue.default', 'database') }}</td>
        </tr>
    </table>
</div>
@endsection
