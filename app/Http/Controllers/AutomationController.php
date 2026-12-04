<?php

namespace App\Http\Controllers;

use App\Jobs\DispatchScheduledReportsJob;
use App\Mail\TestAutomationMail;
use App\Models\ActivityLog;
use App\Models\AutomationRecipient;
use App\Models\AutomationSetting;
use App\Models\EmailLog;
use App\Models\User;
use App\Services\AttendanceReportService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class AutomationController extends Controller
{
    protected AttendanceReportService $reportService;

    public function __construct(AttendanceReportService $reportService)
    {
        $this->reportService = $reportService;
    }

    /**
     * Authorize that the current authenticated user has administrative privileges
     */
    protected function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $isAuthorized = $user->isSuperAdmin()
            || $user->isAdmin()
            || $user->hasRole(['super_admin', 'Super Admin', 'admin', 'Admin', 'coordinator', 'Coordinator'])
            || $user->hasPermissionTo('manage-automation')
            || $user->hasPermissionTo('view-automation');

        if (! $isAuthorized) {
            abort(403, 'Unauthorized: Access to Automation & Email Management requires administrative privileges.');
        }
    }

    /**
     * Automation Overview Dashboard Data
     */
    public function overview(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $settings = AutomationSetting::instance();
        $tz = 'Asia/Manila';

        // Email counters
        $totalSent = EmailLog::where('status', 'sent')->count();
        $totalFailed = EmailLog::where('status', 'failed')->count();
        $totalQueued = EmailLog::where('status', 'queued')->count();
        $totalAll = EmailLog::count();

        // Calculate next scheduled executions
        $now = Carbon::now($tz);

        // Next Daily
        $dailyParts = explode(':', $settings->daily_report_time ?: '21:00');
        $nextDaily = $now->copy()->setTime((int) $dailyParts[0], (int) ($dailyParts[1] ?? 0), 0);
        if ($now->greaterThanOrEqualTo($nextDaily)) {
            $nextDaily->addDay();
        }

        // Next Weekly
        $weeklyDay = (int) ($settings->weekly_report_day ?: 1); // 1 = Monday
        $weeklyParts = explode(':', $settings->weekly_report_time ?: '08:00');
        $nextWeekly = $now->copy()->next($weeklyDay)->setTime((int) $weeklyParts[0], (int) ($weeklyParts[1] ?? 0), 0);
        if ($now->dayOfWeek === $weeklyDay) {
            $candidate = $now->copy()->setTime((int) $weeklyParts[0], (int) ($weeklyParts[1] ?? 0), 0);
            if ($now->lessThan($candidate)) {
                $nextWeekly = $candidate;
            }
        }

        // Next Monthly
        $monthlyDay = (int) ($settings->monthly_report_day ?: 1);
        $monthlyParts = explode(':', $settings->monthly_report_time ?: '08:00');
        $nextMonthly = $now->copy()->day($monthlyDay)->setTime((int) $monthlyParts[0], (int) ($monthlyParts[1] ?? 0), 0);
        if ($now->greaterThanOrEqualTo($nextMonthly)) {
            $nextMonthly->addMonth()->day($monthlyDay)->setTime((int) $monthlyParts[0], (int) ($monthlyParts[1] ?? 0), 0);
        }

        // Overall automation status
        $isAnyActive = $settings->daily_report_enabled
            || $settings->weekly_report_enabled
            || $settings->monthly_report_enabled
            || $settings->activity_reminders_enabled;

        // SMTP Connection quick diagnostic
        $smtpStatus = $this->quickSmtpCheck();

        return response()->json([
            'status' => 'success',
            'overall_status' => $isAnyActive ? 'Active' : 'Disabled',
            'schedules' => [
                'daily' => [
                    'enabled' => (bool) $settings->daily_report_enabled,
                    'time' => $settings->daily_report_time,
                    'last_run' => $settings->last_daily_run_at ? $settings->last_daily_run_at->format('Y-m-d H:i:s') : null,
                    'next_run' => $settings->daily_report_enabled ? $nextDaily->format('Y-m-d H:i:s') : null,
                ],
                'weekly' => [
                    'enabled' => (bool) $settings->weekly_report_enabled,
                    'day' => (int) $settings->weekly_report_day,
                    'time' => $settings->weekly_report_time,
                    'last_run' => $settings->last_weekly_run_at ? $settings->last_weekly_run_at->format('Y-m-d H:i:s') : null,
                    'next_run' => $settings->weekly_report_enabled ? $nextWeekly->format('Y-m-d H:i:s') : null,
                ],
                'monthly' => [
                    'enabled' => (bool) $settings->monthly_report_enabled,
                    'day' => (int) $settings->monthly_report_day,
                    'time' => $settings->monthly_report_time,
                    'last_run' => $settings->last_monthly_run_at ? $settings->last_monthly_run_at->format('Y-m-d H:i:s') : null,
                    'next_run' => $settings->monthly_report_enabled ? $nextMonthly->format('Y-m-d H:i:s') : null,
                ],
                'reminders' => [
                    'enabled' => (bool) $settings->activity_reminders_enabled,
                    'hours_before' => (int) $settings->activity_reminder_hours_before,
                    'time' => $settings->activity_reminder_time,
                    'last_run' => $settings->last_reminder_run_at ? $settings->last_reminder_run_at->format('Y-m-d H:i:s') : null,
                ],
            ],
            'counters' => [
                'total_processed' => $totalSent,
                'total_failed' => $totalFailed,
                'total_queued' => $totalQueued,
                'total_all' => $totalAll,
            ],
            'smtp' => $smtpStatus,
            'settings' => $settings,
            'server_time' => Carbon::now($tz)->format('Y-m-d H:i:s T'),
        ]);
    }

    /**
     * Get Settings
     */
    public function getSettings(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'status' => 'success',
            'settings' => AutomationSetting::instance(),
        ]);
    }

    /**
     * Update Schedule & Automation Settings
     */
    public function updateSettings(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'daily_report_enabled' => 'nullable|boolean',
            'daily_report_time' => 'nullable|string|regex:/^(?:[01]\d|2[0-3]):[0-5]\d$/',
            'weekly_report_enabled' => 'nullable|boolean',
            'weekly_report_day' => 'nullable|integer|between:0,6',
            'weekly_report_time' => 'nullable|string|regex:/^(?:[01]\d|2[0-3]):[0-5]\d$/',
            'monthly_report_enabled' => 'nullable|boolean',
            'monthly_report_day' => 'nullable|integer|between:1,31',
            'monthly_report_time' => 'nullable|string|regex:/^(?:[01]\d|2[0-3]):[0-5]\d$/',
            'activity_reminders_enabled' => 'nullable|boolean',
            'activity_reminder_hours_before' => 'nullable|integer|min:1|max:168',
            'activity_reminder_time' => 'nullable|string|regex:/^(?:[01]\d|2[0-3]):[0-5]\d$/',
            'safe_testing_mode' => 'nullable|boolean',
            'test_email_recipient' => 'nullable|email',
        ]);

        $settings = AutomationSetting::instance();
        $settings->update($validated);

        ActivityLog::create([
            'user_name' => $request->user()->name,
            'action' => 'UPDATE_AUTOMATION_SETTINGS',
            'module' => 'Automation & Email',
            'description' => 'Updated automated task schedules and delivery configurations.',
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Automation settings updated successfully.',
            'settings' => $settings->fresh(),
        ]);
    }

    /**
     * List Configured Authorized Recipients
     */
    public function getRecipients(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $recipients = AutomationRecipient::with('user:id,name,email,role')
            ->orderBy('role_type', 'asc')
            ->orderBy('name', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'recipients' => $recipients,
        ]);
    }

    /**
     * Store New Authorized Recipient
     */
    public function storeRecipient(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:automation_recipients,email',
            'role_type' => 'required|string|in:super_admin,admin,coordinator,ministry_leader,staff',
            'ministry' => 'required|string|max:100',
            'receive_daily' => 'nullable|boolean',
            'receive_weekly' => 'nullable|boolean',
            'receive_monthly' => 'nullable|boolean',
            'receive_reminders' => 'nullable|boolean',
            'receive_admin_alerts' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        // Attempt linking to existing user
        $linkedUser = User::where('email', $validated['email'])->first();
        $validated['user_id'] = $linkedUser ? $linkedUser->id : null;

        $recipient = AutomationRecipient::create($validated);

        ActivityLog::create([
            'user_name' => $request->user()->name,
            'action' => 'CREATE_AUTOMATION_RECIPIENT',
            'module' => 'Automation & Email',
            'description' => "Added authorized email recipient '{$recipient->name}' ({$recipient->email}) for '{$recipient->ministry}'.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Recipient added successfully.',
            'recipient' => $recipient,
        ]);
    }

    /**
     * Update Authorized Recipient
     */
    public function updateRecipient(Request $request, int $id): JsonResponse
    {
        $this->authorizeAdmin($request);

        $recipient = AutomationRecipient::findOrFail($id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => "required|email|unique:automation_recipients,email,{$id}",
            'role_type' => 'required|string|in:super_admin,admin,coordinator,ministry_leader,staff',
            'ministry' => 'required|string|max:100',
            'receive_daily' => 'nullable|boolean',
            'receive_weekly' => 'nullable|boolean',
            'receive_monthly' => 'nullable|boolean',
            'receive_reminders' => 'nullable|boolean',
            'receive_admin_alerts' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        $recipient->update($validated);

        ActivityLog::create([
            'user_name' => $request->user()->name,
            'action' => 'UPDATE_AUTOMATION_RECIPIENT',
            'module' => 'Automation & Email',
            'description' => "Updated authorized email recipient '{$recipient->name}' ({$recipient->email}).",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Recipient updated successfully.',
            'recipient' => $recipient,
        ]);
    }

    /**
     * Delete Authorized Recipient
     */
    public function deleteRecipient(Request $request, int $id): JsonResponse
    {
        $this->authorizeAdmin($request);

        $recipient = AutomationRecipient::findOrFail($id);
        $name = $recipient->name;
        $recipient->delete();

        ActivityLog::create([
            'user_name' => $request->user()->name,
            'action' => 'DELETE_AUTOMATION_RECIPIENT',
            'module' => 'Automation & Email',
            'description' => "Removed recipient '{$name}' from automated reports.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => "Recipient '{$name}' removed successfully.",
        ]);
    }

    /**
     * Email History / Logs with Filtering and Search
     */
    public function getEmailLogs(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $query = EmailLog::query();

        // Search by recipient email or subject
        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('recipient_email', 'LIKE', "%{$search}%")
                    ->orWhere('recipient_name', 'LIKE', "%{$search}%")
                    ->orWhere('subject', 'LIKE', "%{$search}%");
            });
        }

        // Filter by status
        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        // Filter by email type
        if ($type = $request->input('type')) {
            if ($type !== 'all') {
                $query->where('email_type', $type);
            }
        }

        $perPage = min(100, max(5, (int) $request->input('per_page', 15)));
        $logs = $query->orderBy('created_at', 'desc')->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'logs' => $logs,
        ]);
    }

    /**
     * Manual Trigger for Report Generation (Daily, Weekly, Monthly)
     */
    public function triggerReport(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'report_type' => 'required|string|in:daily,weekly,monthly',
            'date' => 'nullable|date_format:Y-m-d',
        ]);

        $reportType = $validated['report_type'];
        $customDate = $validated['date'] ?? null;

        // Dispatch background queue job
        DispatchScheduledReportsJob::dispatch($reportType, $customDate);

        // Count eligible recipients
        $recipientsCount = AutomationRecipient::active()
            ->when($reportType === 'daily', fn ($q) => $q->where('receive_daily', true))
            ->when($reportType === 'weekly', fn ($q) => $q->where('receive_weekly', true))
            ->when($reportType === 'monthly', fn ($q) => $q->where('receive_monthly', true))
            ->count();

        ActivityLog::create([
            'user_name' => $request->user()->name,
            'action' => 'MANUAL_TRIGGER_REPORT',
            'module' => 'Automation & Email',
            'description' => "Manually triggered {$reportType} attendance report generation for {$recipientsCount} recipients.",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => "Successfully initiated {$reportType} report automation. Jobs queued for {$recipientsCount} authorized recipients.",
            'recipients_count' => $recipientsCount,
        ]);
    }

    /**
     * Send Immediate Test Email
     */
    public function sendTestEmail(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'email' => 'nullable|email',
        ]);

        $settings = AutomationSetting::instance();
        $targetEmail = $validated['email']
            ?: $settings->test_email_recipient
            ?: config('mail.from.address', 'fr.larry@fatimaparish.ph');

        $diagnostics = [
            'mailer' => config('mail.default'),
            'host' => config('mail.mailers.smtp.host'),
            'port' => config('mail.mailers.smtp.port'),
            'encryption' => config('mail.mailers.smtp.encryption') ?? 'tls',
            'from_address' => config('mail.from.address'),
            'from_name' => config('mail.from.name'),
        ];

        $emailLog = EmailLog::create([
            'recipient_email' => $targetEmail,
            'recipient_name' => $request->user()->name,
            'subject' => 'Sanctuary SMTP Integration & Automation Test',
            'email_type' => 'test_email',
            'status' => 'queued',
            'metadata' => $diagnostics,
        ]);

        try {
            Mail::to($targetEmail)->send(new TestAutomationMail($diagnostics, $request->user()->name));

            $emailLog->update([
                'status' => 'sent',
                'sent_at' => Carbon::now('Asia/Manila'),
                'error_message' => null,
            ]);

            ActivityLog::create([
                'user_name' => $request->user()->name,
                'action' => 'SEND_TEST_EMAIL',
                'module' => 'Automation & Email',
                'description' => "Sent test automation email to '{$targetEmail}'. Delivery confirmed.",
                'ip_address' => $request->ip(),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => "Test email successfully delivered to {$targetEmail} via ".config('mail.default').' transport.',
                'log_id' => $emailLog->id,
            ]);
        } catch (Throwable $e) {
            $errorMsg = $e->getMessage();
            $emailLog->update([
                'status' => 'failed',
                'error_message' => $errorMsg,
            ]);

            Log::error("SMTP Test Failed: {$errorMsg}");

            return response()->json([
                'status' => 'error',
                'message' => "SMTP delivery failed: {$errorMsg}",
                'log_id' => $emailLog->id,
            ], 500);
        }
    }

    /**
     * Check SMTP Connection status without exposing passwords
     */
    public function checkSmtpStatus(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'status' => 'success',
            'smtp' => $this->quickSmtpCheck(),
        ]);
    }

    /**
     * Update SMTP Credentials and configuration in .env safely
     */
    public function updateSmtpConfig(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $validated = $request->validate([
            'mailer' => 'required|string|in:smtp,log',
            'host' => 'nullable|string|max:255',
            'port' => 'nullable|integer|min:1|max:65535',
            'encryption' => 'nullable|string|in:tls,ssl,none',
            'username' => 'nullable|string|max:255',
            'password' => 'nullable|string|max:255',
            'from_address' => 'nullable|email|max:255',
            'from_name' => 'nullable|string|max:255',
        ]);

        $mailer = $validated['mailer'];
        $host = $validated['host'] ?? 'smtp.gmail.com';
        $port = (int) ($validated['port'] ?? 587);
        $encryption = $validated['encryption'] ?? 'tls';
        $username = $validated['username'] ?? '';
        $password = $validated['password'] ?? '';
        $fromAddress = $validated['from_address'] ?? ($username ?: config('mail.from.address'));
        $fromName = $validated['from_name'] ?? config('mail.from.name', 'Our Lady of Fatima Parish');

        $envPath = base_path('.env');
        if (! app()->runningUnitTests() && file_exists($envPath)) {
            $envContent = file_get_contents($envPath);

            $replacements = [
                'MAIL_MAILER' => $mailer,
                'MAIL_SCHEME' => $mailer === 'smtp' && $port === 465 ? 'smtps' : 'smtp',
                'MAIL_HOST' => $host,
                'MAIL_PORT' => (string) $port,
                'MAIL_ENCRYPTION' => $encryption,
            ];

            if (! empty($username)) {
                $replacements['MAIL_USERNAME'] = $username;
            }
            if (! empty($password)) {
                $cleanPassword = str_replace(' ', '', $password);
                $replacements['MAIL_PASSWORD'] = $cleanPassword;
            }
            if (! empty($fromAddress)) {
                $replacements['MAIL_FROM_ADDRESS'] = '"'.$fromAddress.'"';
            }
            if (! empty($fromName)) {
                $replacements['MAIL_FROM_NAME'] = '"'.addslashes($fromName).'"';
            }

            foreach ($replacements as $key => $val) {
                if (preg_match("/^{$key}=.*/m", $envContent)) {
                    $envContent = preg_replace("/^{$key}=.*/m", "{$key}={$val}", $envContent);
                } else {
                    $envContent .= "\n{$key}={$val}";
                }
            }

            file_put_contents($envPath, $envContent);
        }

        // Dynamically refresh config in current request
        config([
            'mail.default' => $mailer,
            'mail.mailers.smtp.host' => $host,
            'mail.mailers.smtp.port' => $port,
            'mail.mailers.smtp.encryption' => $encryption,
            'mail.mailers.smtp.username' => ! empty($username) ? $username : config('mail.mailers.smtp.username'),
            'mail.mailers.smtp.password' => ! empty($password) ? str_replace(' ', '', $password) : config('mail.mailers.smtp.password'),
            'mail.from.address' => $fromAddress,
            'mail.from.name' => $fromName,
        ]);

        ActivityLog::create([
            'user_name' => $request->user()->name,
            'action' => 'UPDATE_SMTP_CONFIG',
            'module' => 'Automation & Email',
            'description' => "Updated mail delivery configuration to '{$mailer}' (Host: {$host}:{$port}).",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Email transport configuration updated successfully.',
            'smtp' => $this->quickSmtpCheck(),
        ]);
    }

    /**
     * Helper to perform safe socket connectivity check to configured SMTP server
     */
    protected function quickSmtpCheck(): array
    {
        $mailer = config('mail.default', 'log');
        $host = config('mail.mailers.smtp.host', 'smtp.gmail.com');
        $port = (int) config('mail.mailers.smtp.port', 587);
        $fromAddress = config('mail.from.address', 'noreply@fatimaparish.ph');
        $fromName = config('mail.from.name', 'Our Lady of Fatima Parish');
        $username = config('mail.mailers.smtp.username');

        // Check socket connection
        $connectionOk = false;
        $statusMessage = 'Not connected';

        if ($mailer === 'log') {
            $connectionOk = false;
            $statusMessage = 'Local Log Mode Active (Emails saved to storage/logs/laravel.log; configure SMTP below to deliver to real inboxes)';
        } elseif ($mailer === 'brevo') {
            $hasKey = ! empty(config('services.brevo.key'));
            $host = 'api.brevo.com';
            $port = 443;
            $connectionOk = $hasKey;
            $statusMessage = $hasKey
                ? 'Connected (Brevo HTTPS API • Port 443)'
                : 'Brevo API key missing (Set BREVO_API_KEY in environment)';
        } elseif ($mailer === 'google_script') {
            $hasUrl = ! empty(config('services.google_script.url'));
            $host = 'script.google.com';
            $port = 443;
            $connectionOk = $hasUrl;
            $statusMessage = $hasUrl
                ? 'Connected (Gmail Apps Script HTTPS Relay • Port 443)'
                : 'Google Script URL missing (Set GOOGLE_SCRIPT_MAIL_URL in environment)';
        } elseif (! empty($host)) {
            $errno = 0;
            $errstr = '';
            $fp = @fsockopen($host, $port, $errno, $errstr, 2.5);
            if ($fp) {
                $connectionOk = true;
                $statusMessage = "Connected to {$host}:{$port}";
                fclose($fp);
            } else {
                $connectionOk = false;
                $statusMessage = "Unable to connect to {$host}:{$port} ({$errstr})";
            }
        }

        $isHttpsApi = in_array($mailer, ['brevo', 'google_script'], true);

        return [
            'mailer' => $mailer,
            'host' => $host,
            'port' => $port,
            'encryption' => $isHttpsApi ? 'https' : (config('mail.mailers.smtp.encryption') ?? 'tls'),
            'from_address' => $fromAddress,
            'from_name' => $fromName,
            'has_username' => $isHttpsApi ? ! empty($fromAddress) : ! empty($username),
            'has_password' => match ($mailer) {
                'brevo' => ! empty(config('services.brevo.key')),
                'google_script' => ! empty(config('services.google_script.url')),
                default => ! empty(config('mail.mailers.smtp.password')),
            },
            'connected' => $connectionOk,
            'status_message' => $statusMessage,
        ];
    }
}
