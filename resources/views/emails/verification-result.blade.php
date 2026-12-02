<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $title ?? 'Email Verification - Our Lady of Fatima Parish' }}</title>
    <style>
        body {
            margin: 0;
            padding: 0;
            background-color: #0b1329;
            background: linear-gradient(135deg, #070d1e 0%, #0f1c38 50%, #070d1e 100%);
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #f8fafc;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .card {
            max-width: 540px;
            width: 100%;
            background-color: #ffffff;
            border-radius: 16px;
            overflow: hidden;
            color: #1e293b;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.45);
            border: 1px solid rgba(255, 255, 255, 0.1);
        }
        .header {
            background-color: #0f172a;
            background: linear-gradient(135deg, #0b1329 0%, #1a2c4e 100%);
            padding: 32px 24px;
            text-align: center;
            border-bottom: 3px solid #d97706;
        }
        .sub-title {
            color: #fbbf24;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 2px;
            text-transform: uppercase;
        }
        .main-title {
            color: #ffffff;
            font-size: 22px;
            font-weight: 800;
            margin: 6px 0 2px 0;
            font-family: Georgia, serif;
            letter-spacing: -0.5px;
        }
        .body {
            padding: 32px 28px;
            text-align: center;
        }
        .icon-circle {
            width: 64px;
            height: 64px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 16px;
        }
        .icon-success { background-color: #dcfce7; color: #15803d; }
        .icon-warning { background-color: #fef3c7; color: #b45309; }
        .icon-error { background-color: #fee2e2; color: #b91c1c; }
        .status-heading {
            font-size: 20px;
            font-weight: 800;
            color: #0f172a;
            margin-bottom: 8px;
            font-family: Georgia, serif;
        }
        .details-box {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 16px;
            margin: 20px 0;
            text-align: left;
            font-size: 13px;
        }
        .details-row {
            display: flex;
            justify-content: space-between;
            padding: 6px 0;
            border-bottom: 1px solid #edf2f7;
        }
        .details-row:last-child {
            border-bottom: none;
        }
        .details-label {
            color: #64748b;
            font-weight: 600;
        }
        .details-value {
            color: #0f172a;
            font-weight: 700;
        }
        .btn {
            display: inline-block;
            background-color: #d97706;
            color: #ffffff;
            text-decoration: none;
            padding: 12px 28px;
            border-radius: 8px;
            font-weight: 700;
            font-size: 14px;
            box-shadow: 0 4px 6px -1px rgba(217, 119, 6, 0.3);
            margin-top: 12px;
            transition: background-color 0.2s;
        }
        .btn:hover {
            background-color: #b45309;
        }
        .footer {
            background-color: #f8fafc;
            border-top: 1px solid #e2e8f0;
            padding: 16px;
            text-align: center;
            font-size: 11px;
            color: #94a3b8;
        }
    </style>
</head>
<body>
    <div class="card">
        <!-- Header -->
        <div class="header">
            <div class="sub-title">DIOCESE OF DIGOS &bull; PARISH REGISTRY</div>
            <h1 class="main-title">OUR LADY OF FATIMA PARISH</h1>
            <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Sanctuary Attendance &amp; Member Portal</div>
        </div>

        <!-- Body -->
        <div class="body">
            @if($result === 'verified')
                <div class="icon-circle icon-success">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                </div>
                <h2 class="status-heading">Email Address Verified!</h2>
                <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin: 0 0 16px 0;">
                    Thank you! Your email ownership has been successfully confirmed in the parish attendance management database.
                </p>

                @if($parishioner)
                <div class="details-box">
                    <div class="details-row">
                        <span class="details-label">Parishioner:</span>
                        <span class="details-value">{{ $parishioner->name }}</span>
                    </div>
                    <div class="details-row">
                        <span class="details-label">Member ID:</span>
                        <span class="details-value" style="font-family: monospace;">{{ $parishioner->member_id }}</span>
                    </div>
                    <div class="details-row">
                        <span class="details-label">Ministry:</span>
                        <span class="details-value" style="color: #166534;">{{ $parishioner->ministry }}</span>
                    </div>
                    <div class="details-row">
                        <span class="details-label">Verified Email:</span>
                        <span class="details-value" style="color: #2563eb;">{{ $parishioner->email }}</span>
                    </div>
                    <div class="details-row">
                        <span class="details-label">Confirmed At:</span>
                        <span class="details-value">
                            {{ $parishioner->email_verified_at ? $parishioner->email_verified_at->format('M d, Y h:i A') : date('M d, Y h:i A') }}
                        </span>
                    </div>
                </div>
                @endif

                <p style="font-size: 12px; color: #475569; margin-bottom: 20px;">
                    You are now fully primed to receive upcoming Mass schedules, ministry duty reminders, and pastoral attendance reports.
                </p>

                <a href="/login" class="btn">Proceed to Sanctuary Portal</a>

            @elseif($result === 'already_verified')
                <div class="icon-circle icon-warning">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="12" y1="8" x2="12" y2="12"></line>
                        <line x1="12" y1="16" x2="12.01" y2="16"></line>
                    </svg>
                </div>
                <h2 class="status-heading">Already Verified</h2>
                <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 20px;">
                    This email address is already verified in our registry. No further action is required.
                </p>
                <a href="/login" class="btn">Return to Sanctuary Portal</a>

            @elseif($result === 'expired')
                <div class="icon-circle icon-warning">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                </div>
                <h2 class="status-heading" style="color: #92400e;">Verification Link Expired</h2>
                <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 20px;">
                    This verification link has expired (links are valid for 48 hours). Please contact the parish administrator or ask your ministry coordinator to resend a fresh verification link.
                </p>
                <a href="/login" class="btn">Back to Login</a>

            @else
                <div class="icon-circle icon-error">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="15" y1="9" x2="9" y2="15"></line>
                        <line x1="9" y1="9" x2="15" y2="15"></line>
                    </svg>
                </div>
                <h2 class="status-heading" style="color: #991b1b;">Invalid Verification Link</h2>
                <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 20px;">
                    {{ $message ?? 'This verification link is invalid or may have been superseded by a newer email correction.' }}
                </p>
                <a href="/login" class="btn">Return to Portal</a>
            @endif
        </div>

        <!-- Footer -->
        <div class="footer">
            Our Lady of Fatima Parish &bull; Diocese of Digos &bull; Secure Email Verification
        </div>
    </div>
</body>
</html>
