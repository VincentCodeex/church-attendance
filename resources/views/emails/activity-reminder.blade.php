@extends('emails.layout')

@section('content')
<div style="margin-bottom: 24px;">
    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #d97706; font-weight: 700;">
        LITURGICAL DUTY &amp; CHURCH ACTIVITY REMINDER
    </div>
    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 8px 0; font-family: Georgia, serif;">
        {{ $activity['name'] }}
    </h2>
    <p style="margin: 0; font-size: 14px; color: #64748b;">
        Pax et bonum, <strong>{{ $recipientName }}</strong>. You are scheduled for liturgical service at Our Lady of Fatima Parish.
    </p>
</div>

<!-- Mass Details Card -->
<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <table style="width: 100%; font-size: 14px;">
        <tr>
            <td style="padding: 6px 0; color: #64748b; width: 140px; font-weight: 600;">Celebration:</td>
            <td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $activity['name'] }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Liturgical Season:</td>
            <td style="padding: 6px 0; color: #d97706; font-weight: 600;">{{ $activity['season'] }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Date:</td>
            <td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $activity['date_formatted'] ?? $activity['date'] }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Scheduled Time:</td>
            <td style="padding: 6px 0; color: #2563eb; font-weight: 800; font-size: 16px;">{{ $activity['time'] }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Presider:</td>
            <td style="padding: 6px 0; color: #0f172a;">{{ $activity['presider'] }}</td>
        </tr>
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Assigned Ministry:</td>
            <td style="padding: 6px 0; color: #166534; font-weight: 700;">
                {{ $assignedMinistry ?: 'Liturgical Minister' }}
            </td>
        </tr>
        @if(!empty($activity['language']))
        <tr>
            <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Language:</td>
            <td style="padding: 6px 0; color: #0f172a;">{{ $activity['language'] }}</td>
        </tr>
        @endif
    </table>
</div>

<div style="background-color: #eff6ff; border-left: 4px solid #3b82f6; padding: 14px 18px; border-radius: 4px; margin: 20px 0; font-size: 13px; color: #1e40af;">
    <strong>Sanctuary Check-In Protocol:</strong><br>
    Please arrive at least <strong>15 to 20 minutes prior</strong> to the scheduled celebration to prepare liturgical vestments, enter your PIN at the Sanctuary Kiosk terminal, and join in pre-Mass prayers.
</div>
@endsection
