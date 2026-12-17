<?php

namespace App\Services;

use App\Mail\ParishCommunityNotificationMail;
use App\Models\EmailLog;
use App\Models\Notification;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class ParishNotificationService
{
    /**
     * Create an in-app notification for a specific user (or broadcast when userId is null)
     * and optionally dispatch an email with genuine delivery logging (never faked).
     *
     * @return array{notification: ?Notification, email_sent: bool, email_error: string|null, deduplicated?: bool}
     */
    public function notifyUser(
        ?int $userId,
        string $title,
        string $message,
        string $category = 'system',
        string $type = 'info',
        ?string $link = null,
        bool $sendEmail = false,
        ?string $recipientEmail = null,
        ?string $recipientName = null,
        array $emailDetails = [],
        ?string $dedupeKey = null,
    ): array {
        if ($dedupeKey !== null && $dedupeKey !== '') {
            $existing = Notification::query()
                ->when($userId !== null, fn ($q) => $q->where('user_id', $userId), fn ($q) => $q->whereNull('user_id'))
                ->where('dedupe_key', $dedupeKey)
                ->first();
            if ($existing) {
                return [
                    'notification' => $existing,
                    'email_sent' => false,
                    'email_error' => null,
                    'deduplicated' => true,
                ];
            }
        }

        $notification = Notification::create([
            'user_id' => $userId,
            'title' => $title,
            'message' => $message,
            'type' => $type,
            'category' => $category,
            'channel' => $sendEmail ? 'email' : 'in_app',
            'delivery_status' => 'sent',
            'link' => $link,
            'dedupe_key' => $dedupeKey,
            'is_read' => false,
        ]);

        $emailSent = false;
        $emailError = null;

        if ($sendEmail) {
            if (! $recipientEmail && $userId) {
                $user = User::find($userId);
                $recipientEmail = $user?->email;
                $recipientName = $recipientName ?? $user?->name;
            }

            if ($recipientEmail && filter_var($recipientEmail, FILTER_VALIDATE_EMAIL)) {
                $mailable = new ParishCommunityNotificationMail(
                    title: $title,
                    bodyText: $message,
                    category: ucfirst(str_replace('_', ' ', $category)),
                    actionUrl: $this->resolveAppUrl($link),
                    actionLabel: 'View in Parish Portal',
                    details: $emailDetails,
                );

                $log = EmailLog::create([
                    'recipient_email' => $recipientEmail,
                    'recipient_name' => $recipientName,
                    'subject' => $mailable->envelope()->subject,
                    'email_type' => $category,
                    'status' => 'queued',
                    'metadata' => ['notification_id' => $notification->id],
                ]);

                try {
                    Mail::to($recipientEmail, $recipientName)->send($mailable);
                    $emailSent = true;
                    $log->update([
                        'status' => 'sent',
                        'sent_at' => Carbon::now('Asia/Manila'),
                        'error_message' => null,
                    ]);
                } catch (Throwable $e) {
                    $emailError = $e->getMessage();
                    Log::error("ParishNotificationService email delivery failed to {$recipientEmail}: {$emailError}");
                    $log->update([
                        'status' => 'failed',
                        'error_message' => $emailError,
                    ]);
                    $notification->update(['delivery_status' => 'failed']);
                }
            }
        }

        return [
            'notification' => $notification,
            'email_sent' => $emailSent,
            'email_error' => $emailError,
        ];
    }

    /**
     * Send individual deduplicated in-app notifications to all active users holding any of the given roles.
     *
     * @param  array<int, string>  $roles
     */
    public function notifyRoles(
        array $roles,
        string $title,
        string $message,
        string $category = 'system',
        string $type = 'info',
        ?string $link = null,
        ?string $dedupePrefix = null,
        ?int $excludeUserId = null
    ): int {
        $users = User::whereHas('roles', fn ($q) => $q->whereIn('name', $roles))
            ->where(fn ($q) => $q->whereNull('status')->orWhere('status', 'active'))
            ->when($excludeUserId, fn ($q) => $q->where('id', '!=', $excludeUserId))
            ->get();

        return $this->notifyUsers($users, $title, $message, $category, $type, $link, $dedupePrefix);
    }

    /**
     * Send individual deduplicated in-app notifications to a collection of User models.
     *
     * @param  iterable<int, User>  $users
     */
    public function notifyUsers(
        iterable $users,
        string $title,
        string $message,
        string $category = 'system',
        string $type = 'info',
        ?string $link = null,
        ?string $dedupePrefix = null
    ): int {
        $count = 0;
        $seen = [];

        foreach ($users as $user) {
            if (! $user instanceof User || ! $user->isActive() || isset($seen[$user->id])) {
                continue;
            }
            $seen[$user->id] = true;

            $key = $dedupePrefix ? "{$dedupePrefix}:u{$user->id}" : null;
            $res = $this->notifyUser(
                userId: $user->id,
                title: $title,
                message: $message,
                category: $category,
                type: $type,
                link: $link,
                sendEmail: false,
                dedupeKey: $key,
            );

            if (empty($res['deduplicated'])) {
                $count++;
            }
        }

        return $count;
    }

    protected function resolveAppUrl(?string $path): string
    {
        $base = config('app.public_url') ?: config('app.url', 'https://churchattendance.test');
        $base = rtrim((string) $base, '/');

        if (! $path) {
            return $base.'/dashboard';
        }
        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return $path;
        }

        return $base.'/'.ltrim($path, '/');
    }
}
