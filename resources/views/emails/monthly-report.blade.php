@extends('emails.layout')

@section('content')
<div style="margin-bottom: 24px;">
    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #d97706; font-weight: 700;">
        MONTHLY ATTENDANCE AUDIT &bull; {{ $report['period']['formatted'] }}
    </div>
    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 8px 0; font-family: Georgia, serif;">
        Monthly Comprehensive Pastoral Review
    </h2>
    <p style="margin: 0; font-size: 14px; color: #64748b;">
        Pax et bonum, <strong>{{ $recipientName }}</strong>. Here is the official monthly attendance performance audit for <strong>{{ $report['ministry_scope'] }}</strong>.
    </p>
</div>

<!-- Monthly Stats Cards -->
<table style="width: 100%; margin: 20px 0;">
    <tr>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #2563eb;">{{ $report['summary']['total_present'] }}</div>
                <div class="stat-label">Total Verified Attendances</div>
            </div>
        </td>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #16a34a;">{{ $report['summary']['attendance_percentage'] }}%</div>
                <div class="stat-label">Monthly Attendance Rate</div>
            </div>
        </td>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #d97706;">{{ $report['summary']['total_masses'] }}</div>
                <div class="stat-label">Mass Celebrations</div>
            </div>
        </td>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #dc2626;">{{ $report['summary']['absent_count'] }}</div>
                <div class="stat-label">Total Absences</div>
            </div>
        </td>
    </tr>
</table>

<!-- Ministry Performance Summary -->
@if(!empty($report['ministry_performance']))
<div style="margin: 24px 0;">
    <h3 style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">
        Ministry Performance Ranking &amp; Statistics
    </h3>
    <table class="data-table">
        <thead>
            <tr>
                <th>Rank &amp; Ministry</th>
                <th style="text-align: center;">Members</th>
                <th style="text-align: center;">Attendances</th>
                <th style="text-align: center;">On-Time</th>
                <th style="text-align: center;">Absent</th>
                <th style="text-align: right;">Compliance Index</th>
            </tr>
        </thead>
        <tbody>
            @foreach($report['ministry_performance'] as $idx => $min)
            <tr>
                <td style="font-weight: 600;">
                    <span style="display: inline-block; width: 20px; font-weight: 800; color: #d97706;">#{{ $idx + 1 }}</span>
                    {{ $min['ministry'] }}
                </td>
                <td style="text-align: center;">{{ $min['members_count'] }}</td>
                <td style="text-align: center; color: #16a34a; font-weight: 700;">{{ $min['total_attendances'] }}</td>
                <td style="text-align: center;">{{ $min['on_time_count'] }}</td>
                <td style="text-align: center; color: #dc2626;">{{ $min['absent_count'] }}</td>
                <td style="text-align: right; font-weight: 700; color: #0f172a;">{{ $min['attendance_rate'] }}%</td>
            </tr>
            @endforeach
        </tbody>
    </table>
</div>
@endif

<!-- Highest Attendance Recognition -->
@if(!empty($report['highest_attendance']))
<div style="margin: 24px 0;">
    <h3 style="font-size: 15px; font-weight: 700; color: #166534; margin-bottom: 8px;">
        Most Frequent Sanctuary Attendees ({{ $report['period']['formatted'] }})
    </h3>
    <table class="data-table">
        <thead>
            <tr>
                <th>Member Name</th>
                <th>Member ID</th>
                <th>Ministry</th>
                <th>Zone</th>
                <th style="text-align: right;">Presence Frequency</th>
            </tr>
        </thead>
        <tbody>
            @foreach($report['highest_attendance'] as $top)
            <tr>
                <td style="font-weight: 600; color: #0f172a;">{{ $top['name'] }}</td>
                <td style="color: #64748b;">{{ $top['member_id'] }}</td>
                <td>{{ $top['ministry'] }}</td>
                <td>{{ $top['zone'] }}</td>
                <td style="text-align: right; font-weight: 700; color: #16a34a;">{{ $top['present_count'] }} celebrations</td>
            </tr>
            @endforeach
        </tbody>
    </table>
</div>
@endif

<!-- Low Attendance Risk Group -->
@if(!empty($report['low_attendance']))
<div class="alert-box">
    <div style="font-weight: 700; color: #991b1b; font-size: 14px; margin-bottom: 6px;">
        &bull; Low Attendance / Pastoral Follow-Up Recommended ({{ count($report['low_attendance']) }} Members)
    </div>
    <div style="font-size: 12px; color: #7f1d1d; margin-bottom: 10px;">
        Members with low participation or irregular attendance during the past month:
    </div>
    <table style="width: 100%; font-size: 12px;">
        @foreach($report['low_attendance'] as $low)
        <tr>
            <td style="padding: 4px 0; font-weight: 600; color: #991b1b;">{{ $low['name'] }} ({{ $low['member_id'] }})</td>
            <td style="padding: 4px 0; color: #475569;">{{ $low['ministry'] }}</td>
            <td style="padding: 4px 0; color: #64748b;">{{ $low['zone'] }}</td>
            <td style="padding: 4px 0; text-align: right; color: #dc2626; font-weight: 700;">
                {{ $low['present_count'] }} attended / {{ $low['absent_count'] }} absent
            </td>
        </tr>
        @endforeach
    </table>
</div>
@endif
@endsection
