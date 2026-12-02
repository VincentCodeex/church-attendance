@extends('emails.layout')

@section('content')
<div style="margin-bottom: 24px;">
    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #d97706; font-weight: 700;">
        DAILY ATTENDANCE SUMMARY &bull; {{ $report['period']['formatted'] }}
    </div>
    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 8px 0; font-family: Georgia, serif;">
        Liturgical Attendance &amp; Ministry Roster
    </h2>
    <p style="margin: 0; font-size: 14px; color: #64748b;">
        Pax et bonum, <strong>{{ $recipientName }}</strong>. Here is the automated attendance audit for <strong>{{ $report['ministry_scope'] }}</strong> on {{ $report['period']['formatted'] }}.
    </p>
</div>

<!-- Stats Grid -->
<table style="width: 100%; margin: 20px 0;">
    <tr>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #2563eb;">{{ $report['summary']['total_present'] }}</div>
                <div class="stat-label">Ministers Present</div>
            </div>
        </td>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #16a34a;">{{ $report['summary']['attendance_percentage'] }}%</div>
                <div class="stat-label">Attendance Rate</div>
            </div>
        </td>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #d97706;">{{ $report['summary']['on_time_count'] }}</div>
                <div class="stat-label">On-Time Checkins</div>
            </div>
        </td>
        <td style="width: 25%; padding: 4px;">
            <div class="stat-card">
                <div class="stat-number" style="color: #dc2626;">{{ $report['summary']['incomplete_count'] }}</div>
                <div class="stat-label">Incomplete / Absent</div>
            </div>
        </td>
    </tr>
</table>

<!-- Punctuality Breakdown -->
<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
    <div style="font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 8px;">
        Punctuality &amp; Presence Status
    </div>
    <div style="display: flex; gap: 16px; font-size: 13px;">
        <span style="color: #166534; font-weight: 600;">&bull; On-Time: {{ $report['summary']['on_time_count'] }}</span>
        <span style="color: #92400e; font-weight: 600; margin-left: 12px;">&bull; Grace Period: {{ $report['summary']['grace_count'] }}</span>
        <span style="color: #9a3412; font-weight: 600; margin-left: 12px;">&bull; Late: {{ $report['summary']['late_count'] }}</span>
        <span style="color: #991b1b; font-weight: 600; margin-left: 12px;">&bull; Absent: {{ $report['summary']['absent_count'] }}</span>
    </div>
</div>

<!-- Ministry Breakdown Table -->
@if(!empty($report['ministry_breakdown']))
<div style="margin: 24px 0;">
    <h3 style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">
        Ministry Attendance Overview
    </h3>
    <table class="data-table">
        <thead>
            <tr>
                <th>Ministry</th>
                <th style="text-align: center;">Registered</th>
                <th style="text-align: center;">Scheduled</th>
                <th style="text-align: center;">Present</th>
                <th style="text-align: center;">On-Time</th>
                <th style="text-align: center;">Late / Absent</th>
                <th style="text-align: right;">Rate</th>
            </tr>
        </thead>
        <tbody>
            @foreach($report['ministry_breakdown'] as $min)
            <tr>
                <td style="font-weight: 600;">{{ $min['ministry'] }}</td>
                <td style="text-align: center;">{{ $min['registered_count'] }}</td>
                <td style="text-align: center;">{{ $min['scheduled_count'] }}</td>
                <td style="text-align: center; color: #16a34a; font-weight: 700;">{{ $min['present_count'] }}</td>
                <td style="text-align: center;">{{ $min['on_time_count'] }}</td>
                <td style="text-align: center; color: #dc2626;">{{ $min['late_count'] }} / {{ $min['absent_count'] }}</td>
                <td style="text-align: right; font-weight: 700;">{{ $min['attendance_percentage'] }}%</td>
            </tr>
            @endforeach
        </tbody>
    </table>
</div>
@endif

<!-- Incomplete / Missing Duties Alert -->
@if(!empty($report['incomplete_records']))
<div class="alert-box">
    <div style="font-weight: 700; color: #991b1b; font-size: 14px; margin-bottom: 6px;">
        &bull; Unrecorded / Incomplete Attendance Records ({{ count($report['incomplete_records']) }})
    </div>
    <div style="font-size: 12px; color: #7f1d1d;">
        The following assigned ministers did not complete attendance verification:
    </div>
    <table style="width: 100%; margin-top: 10px; font-size: 12px;">
        @foreach($report['incomplete_records'] as $inc)
        <tr>
            <td style="padding: 4px 0; font-weight: 600; color: #991b1b;">{{ $inc['parishioner_name'] }} ({{ $inc['member_id'] }})</td>
            <td style="padding: 4px 0; color: #475569;">{{ $inc['ministry'] }}</td>
            <td style="padding: 4px 0; color: #64748b;">{{ $inc['mass_name'] }}</td>
            <td style="padding: 4px 0; text-align: right; color: #dc2626; font-weight: 700;">{{ $inc['status'] }}</td>
        </tr>
        @endforeach
    </table>
</div>
@endif

<!-- Recorded Attendances Today -->
@if(!empty($report['recent_attendances']))
<div style="margin-top: 24px;">
    <h3 style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">
        Verified Check-Ins ({{ count($report['recent_attendances']) }})
    </h3>
    <table class="data-table">
        <thead>
            <tr>
                <th>Minister</th>
                <th>Ministry</th>
                <th>Celebration</th>
                <th>Time</th>
                <th>Status</th>
            </tr>
        </thead>
        <tbody>
            @foreach($report['recent_attendances'] as $att)
            <tr>
                <td style="font-weight: 600;">{{ $att['parishioner_name'] }}</td>
                <td>{{ $att['ministry'] }}</td>
                <td>{{ $att['mass_name'] }}</td>
                <td>{{ $att['check_in_time'] }}</td>
                <td>
                    @if($att['status'] === 'On-Time')
                        <span class="badge badge-ontime">On-Time</span>
                    @elseif($att['status'] === 'Grace Period')
                        <span class="badge badge-grace">Grace</span>
                    @elseif($att['status'] === 'Late')
                        <span class="badge badge-late">Late</span>
                    @else
                        <span class="badge badge-absent">{{ $att['status'] }}</span>
                    @endif
                </td>
            </tr>
            @endforeach
        </tbody>
    </table>
</div>
@endif
@endsection
