OUR LADY OF FATIMA PARISH - DIOCESE OF DIGOS
WEEKLY PASTORAL BULLETIN: {{ $report['period']['formatted'] }}
Ministry Scope: {{ $report['ministry_scope'] }}

Dear {{ $recipientName }},

Here is the weekly attendance summary and member frequency audit:

WEEKLY TOTALS:
- Total Registered Members: {{ $report['summary']['total_registered'] }}
- Total Attendances: {{ $report['summary']['total_present'] }}
- Weekly Attendance Rate: {{ $report['summary']['attendance_percentage'] }}%
- On-Time Checkins: {{ $report['summary']['on_time_count'] }}
- Recorded Absences: {{ $report['summary']['absent_count'] }}

MINISTRY COMPARISON:
@foreach($report['ministry_comparison'] as $min)
* {{ $min['ministry'] }}: {{ $min['total_attendances'] }} present ({{ $min['attendance_rate'] }}%) | {{ $min['absent_count'] }} absent
@endforeach

HIGHEST ATTENDANCE:
@foreach($report['highest_attendance'] as $top)
- {{ $top['name'] }} ({{ $top['ministry'] }}): {{ $top['present_count'] }} celebrations attended
@endforeach

LOW ATTENDANCE / ATTENTION REQUIRED:
@foreach($report['low_attendance'] as $low)
- {{ $low['name'] }} ({{ $low['ministry'] }}): {{ $low['present_count'] }} attended, {{ $low['absent_count'] }} absent
@endforeach

Confidential Pastoral Document.
