@extends('emails.layout')

@section('content')
<div style="margin-bottom: 24px; text-align: center;">
    <div style="display: inline-block; background-color: #fef3c7; border: 1px solid #fde68a; color: #92400e; font-size: 11px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 12px; border-radius: 9999px; margin-bottom: 12px;">
        CONFIRM EMAIL OWNERSHIP
    </div>
    <h2 style="font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 8px 0; font-family: Georgia, serif;">
        Welcome to {{ $parishName }}
    </h2>
    <p style="font-size: 14px; color: #64748b; margin: 0; line-height: 1.5;">
        Pax et bonum, <strong>{{ $parishioner->name }}</strong>! You have been registered into the official parish attendance registry.
    </p>
</div>

<!-- 6-Digit Verification Code Card -->
<div style="background-color: #f0fdf4; border: 2px dashed #16a34a; border-radius: 12px; padding: 24px 20px; text-align: center; margin: 24px 0;">
    <div style="font-size: 11px; font-weight: 800; color: #15803d; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 8px;">
        Your 6-Digit Verification Code
    </div>
    <div style="font-size: 38px; font-weight: 900; letter-spacing: 10px; color: #166534; font-family: 'Courier New', Courier, monospace; margin: 8px 0;">
        {{ $verificationCode }}
    </div>
    <div style="font-size: 12px; color: #4b5563; margin-top: 8px; line-height: 1.4;">
        Enter this 6-digit code at <a href="{{ url('/parish/verify-code') }}" style="color: #15803d; font-weight: 700; text-decoration: underline;">{{ url('/parish/verify-code') }}</a><br>
        or click the direct verification button below.
    </div>
</div>

<!-- Parishioner Credentials & Registry Card -->
<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <div style="font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; pb: 6px;">
        Parish Registry Profile
    </div>
    <table style="width: 100%; font-size: 13px;">
        <tr>
            <td style="padding: 6px 0; color: #64748b; width: 140px; font-weight: 600;">Member ID:</td>
            <td style="padding: 6px 0; color: #0f172a; font-weight: 800; font-family: monospace;">{{ $parishioner->member_id }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Ministry:</td>
            <td style="padding: 6px 0; color: #166534; font-weight: 700;">{{ $parishioner->ministry }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Zone &amp; GKK:</td>
            <td style="padding: 6px 0; color: #0f172a;">{{ $parishioner->zone }} &bull; {{ $parishioner->gkk ?: 'Sanctuary Main' }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Registered Email:</td>
            <td style="padding: 6px 0; color: #2563eb; font-weight: 600;">{{ $parishioner->email }}</td>
        </tr>
    </table>
</div>

<!-- Primary Call to Action Button -->
<div style="text-align: center; margin: 32px 0;">
    <a href="{{ $verificationUrl }}"
       target="_blank"
       style="display: inline-block; background-color: #d97706; background: linear-gradient(135deg, #d97706 0%, #b45309 100%); color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 800; padding: 14px 32px; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(217, 119, 6, 0.3); letter-spacing: 0.3px;">
        VERIFY MY EMAIL ADDRESS
    </a>
    <div style="font-size: 11px; color: #94a3b8; margin-top: 10px;">
        This secure verification link will expire in <strong>48 hours</strong>.
    </div>
</div>

<!-- Fallback URL -->
<div style="background-color: #f1f5f9; border-radius: 6px; padding: 14px; margin-top: 24px; font-size: 11px; color: #64748b; word-break: break-all;">
    <div style="font-weight: 700; color: #475569; margin-bottom: 4px;">Having trouble with the button?</div>
    Copy and paste the following verification link directly into your web browser:
    <div style="margin-top: 6px; font-family: monospace; color: #2563eb;">
        {{ $verificationUrl }}
    </div>
</div>

<!-- Security Alert -->
<div style="margin-top: 24px; font-size: 12px; color: #64748b; border-left: 3px solid #cbd5e1; padding-left: 12px;">
    <strong>Security Notice:</strong> If you did not register or did not authorize this registration with Our Lady of Fatima Parish, you may safely ignore this message. No email address is marked as verified until the link above is accessed.
</div>
@endsection
