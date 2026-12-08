@extends('emails.layout')

@section('content')
<div style="margin-bottom: 20px;">
    <span style="display: inline-block; background-color: #fef3c7; border: 1px solid #fde68a; color: #92400e; font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; padding: 4px 10px; border-radius: 9999px; margin-bottom: 10px;">
        {{ $category }}
    </span>
    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 10px 0; font-family: Georgia, serif;">
        {{ $title }}
    </h2>
    <p style="font-size: 14px; color: #334155; margin: 0; line-height: 1.65; white-space: pre-line;">{{ $bodyText }}</p>
</div>

@if(! empty($details))
<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 20px 0;">
    <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
        @foreach($details as $label => $value)
            <tr>
                <td style="padding: 6px 0; color: #64748b; width: 150px; font-weight: 600;">{{ $label }}:</td>
                <td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $value }}</td>
            </tr>
        @endforeach
    </table>
</div>
@endif

@if(! empty($actionUrl))
<div style="text-align: center; margin: 28px 0;">
    <a href="{{ $actionUrl }}"
       target="_blank"
       style="display: inline-block; background-color: #15284b; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 800; padding: 12px 26px; border-radius: 8px;">
        {{ $actionLabel ?: 'Open Parish Portal' }}
    </a>
</div>
@endif
@endsection
