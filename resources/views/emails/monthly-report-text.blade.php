OUR LADY OF FATIMA PARISH - DIOCESE OF DIGOS
MONTHLY ATTENDANCE COMPREHENSIVE AUDIT: {{ $report['period']['formatted'] }}
Ministry Scope: {{ $report['ministry_scope'] }}

Dear {{ $recipientName }},

Here is the monthly attendance performance summary:

MONTHLY SUMMARY:
- Registered Members: {{ $report['summary']['total_registered'] }}
- Total Attendances: {{ $report['summary']['total_present'] }}
- Overall Attendance Rate: {{ $report['summary']['attendance_percentage'] }}%
- Mass Celebrations Conducted: {{ $report['summary']['total_masses'] }}
- Total Absences: {{ $report['summary']['absent_count'] }}

MINISTRY PERFORMANCE:
@foreach($report['ministry_performance'] as $idx => $min)
{{ $idx + 1 }}. {{ $min['ministry'] }} - Rate: {{ $min['attendance_rate'] }}% ({{ $min['total_attendances'] }} present, {{ $min['absent_count'] }} absent)
@endforeach

HIGHEST FREQUENCY:
@foreach($report['highest_attendance'] as $top)
- {{ $top['name'] }} ({{ $top['ministry'] }}): {{ $top['present_count'] }} celebrations
@endforeach

LOW ATTENDANCE:
@foreach($report['low_attendance'] as $low)
- {{ $low['name'] }} ({{ $low['ministry'] }}): {{ $low['present_count'] }} attended, {{ $low['absent_count'] }} absent
@endforeach

Confidential Pastoral Document.
