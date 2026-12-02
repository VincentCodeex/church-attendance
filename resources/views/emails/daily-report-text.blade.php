OUR LADY OF FATIMA PARISH - DIOCESE OF DIGOS
DAILY ATTENDANCE SUMMARY: {{ $report['period']['formatted'] }}
Ministry Scope: {{ $report['ministry_scope'] }}

Dear {{ $recipientName }},

Here is the daily attendance report for Our Lady of Fatima Parish:

SUMMARY:
- Total Registered Members: {{ $report['summary']['total_registered'] }}
- Ministers Present: {{ $report['summary']['total_present'] }}
- Attendance Rate: {{ $report['summary']['attendance_percentage'] }}%
- On-Time: {{ $report['summary']['on_time_count'] }}
- Grace Period: {{ $report['summary']['grace_count'] }}
- Late: {{ $report['summary']['late_count'] }}
- Absent: {{ $report['summary']['absent_count'] }}
- Incomplete / Missed: {{ $report['summary']['incomplete_count'] }}

MINISTRY BREAKDOWN:
@foreach($report['ministry_breakdown'] as $min)
* {{ $min['ministry'] }}: Present: {{ $min['present_count'] }}/{{ $min['registered_count'] }} ({{ $min['attendance_percentage'] }}%) | On-Time: {{ $min['on_time_count'] }} | Absent: {{ $min['absent_count'] }}
@endforeach

@if(!empty($report['incomplete_records']))
INCOMPLETE RECORDS / MISSED DUTIES:
@foreach($report['incomplete_records'] as $inc)
- {{ $inc['parishioner_name'] }} ({{ $inc['ministry'] }}) - {{ $inc['mass_name'] }} [{{ $inc['status'] }}]
@endforeach
@endif

This is an automated notification from the Church Attendance Management System.
Confidential Pastoral Document.
