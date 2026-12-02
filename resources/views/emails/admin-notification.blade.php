@extends('emails.layout')

@section('content')
<div style="margin-bottom: 24px;">
    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #dc2626; font-weight: 700;">
        ADMINISTRATIVE SYSTEM ALERT
    </div>
    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 8px 0; font-family: Georgia, serif;">
        {{ $title }}
    </h2>
    <p style="margin: 0; font-size: 14px; color: #64748b;">
        Attention, <strong>{{ $recipientName }}</strong>.
    </p>
</div>

<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0; font-size: 14px; line-height: 1.6; color: #334155;">
    {{ $messageText }}
</div>

@if(!empty($details))
<div style="margin-top: 20px;">
    <h3 style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">
        Additional Details
    </h3>
    <table class="data-table">
        @foreach($details as $key => $val)
        <tr>
            <td style="font-weight: 600; width: 180px; color: #475569;">{{ ucwords(str_replace('_', ' ', $key)) }}:</td>
            <td style="color: #0f172a;">{{ is_array($val) ? json_encode($val) : $val }}</td>
        </tr>
        @endforeach
    </table>
</div>
@endif
@endsection
