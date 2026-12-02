OUR LADY OF FATIMA PARISH - DIOCESE OF DIGOS
ACTION REQUIRED: VERIFY YOUR PARISHIONER EMAIL ADDRESS

Dear {{ $parishioner->name }},

Pax et bonum! You have been registered into the official parish attendance registry at {{ $parishName }}.

REGISTRY DETAILS:
- Member ID: {{ $parishioner->member_id }}
- Ministry: {{ $parishioner->ministry }}
- Pastoral Zone: {{ $parishioner->zone }}
- GKK Chapel: {{ $parishioner->gkk ?: 'Sanctuary Main' }}
- Email Address: {{ $parishioner->email }}

========================================
YOUR 6-DIGIT VERIFICATION CODE: {{ $verificationCode }}
========================================

You can verify your email address in two ways:

1. Enter your 6-digit code at:
{{ url('/parish/verify-code') }}

2. OR click your instant verification link:
{{ $verificationUrl }}

This secure verification link expires in 48 hours.

If you did not request this registration, please ignore this email.
Our Lady of Fatima Parish Sanctuary Administration.
