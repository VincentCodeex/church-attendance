<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $subject ?? 'Church Attendance Management System' }}</title>
    <style>
        body {
            margin: 0;
            padding: 0;
            background-color: #f1f5f9;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #1e293b;
            -webkit-text-size-adjust: 100%;
        }
        table {
            border-collapse: collapse;
            width: 100%;
        }
        .container {
            max-width: 680px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 8px;
            overflow: hidden;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
        }
        .header {
            background-color: #0f172a;
            background: linear-gradient(135deg, #0b1329 0%, #1a2c4e 100%);
            padding: 28px 24px;
            text-align: center;
            border-bottom: 3px solid #d97706;
        }
        .header-title {
            color: #ffffff;
            font-size: 22px;
            font-weight: 800;
            margin: 8px 0 2px 0;
            letter-spacing: -0.5px;
            font-family: Georgia, 'Times New Roman', serif;
        }
        .header-sub {
            color: #fbbf24;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 2px;
            font-weight: 700;
            margin: 0;
        }
        .header-location {
            color: #94a3b8;
            font-size: 12px;
            margin-top: 4px;
        }
        .content {
            padding: 32px 28px;
        }
        .badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 9999px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        .badge-ontime { background-color: #dcfce7; color: #166534; }
        .badge-grace { background-color: #fef3c7; color: #92400e; }
        .badge-late { background-color: #ffedd5; color: #9a3412; }
        .badge-absent { background-color: #fee2e2; color: #991b1b; }
        .stat-grid {
            margin: 20px 0;
        }
        .stat-card {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 16px;
            text-align: center;
        }
        .stat-number {
            font-size: 26px;
            font-weight: 800;
            color: #0f172a;
            line-height: 1;
        }
        .stat-label {
            font-size: 11px;
            color: #64748b;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-top: 6px;
        }
        .data-table {
            width: 100%;
            margin: 16px 0;
            font-size: 13px;
        }
        .data-table th {
            background-color: #f1f5f9;
            color: #475569;
            padding: 10px 12px;
            text-align: left;
            font-weight: 700;
            border-bottom: 2px solid #cbd5e1;
        }
        .data-table td {
            padding: 10px 12px;
            border-bottom: 1px solid #e2e8f0;
            color: #334155;
        }
        .alert-box {
            background-color: #fef2f2;
            border-left: 4px solid #ef4444;
            padding: 14px 18px;
            border-radius: 4px;
            margin: 20px 0;
        }
        .footer {
            background-color: #f8fafc;
            border-top: 1px solid #e2e8f0;
            padding: 24px;
            text-align: center;
            font-size: 12px;
            color: #64748b;
        }
        .footer a {
            color: #d97706;
            text-decoration: none;
        }
    </style>
</head>
<body>
    <div style="padding: 24px 12px;">
        <div class="container">
            <!-- Header -->
            <div class="header">
                <div class="header-sub">DIOCESE OF DIGOS &bull; PARISH AUTOMATION</div>
                <h1 class="header-title">OUR LADY OF FATIMA PARISH</h1>
                <div class="header-location">Sanctuary Attendance &amp; Ministry Operations &bull; Asia/Manila Timezone</div>
            </div>

            <!-- Content Area -->
            <div class="content">
                @yield('content')
            </div>

            <!-- Footer -->
            <div class="footer">
                <p style="margin: 0 0 6px 0; font-weight: 600; color: #334155;">
                    Our Lady of Fatima Parish Sanctuary Attendance System
                </p>
                <p style="margin: 0 0 10px 0;">
                    This automated report was generated and dispatched by the church background automation scheduler in accordance with your parish role and ministry assignment.
                </p>
                <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                    Confidential Church Pastoral Document &bull; Do not forward to unauthorized recipients &bull; {{ date('Y') }}
                </p>
            </div>
        </div>
    </div>
</body>
</html>
