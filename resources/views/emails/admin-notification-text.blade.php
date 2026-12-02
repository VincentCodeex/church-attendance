[PARISH ADMIN ALERT] {{ $title }}

Dear {{ $recipientName }},

{{ $messageText }}

@if(!empty($details))
DETAILS:
@foreach($details as $key => $val)
- {{ $key }}: {{ is_array($val) ? json_encode($val) : $val }}
@endforeach
@endif

Our Lady of Fatima Parish - Attendance System.
