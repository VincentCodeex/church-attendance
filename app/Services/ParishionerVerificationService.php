<?php

namespace App\Services;

use App\Mail\ParishionerEmailVerificationMail;
use App\Models\ActivityLog;
use App\Models\EmailLog;
use App\Models\Parishioner;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Throwable;

class ParishionerVerificationService
{
    protected EmailDeliverabilityService $deliverabilityService;

    public function __construct(EmailDeliverabilityService $deliverabilityService)
    {
        $this->deliverabilityService = $deliverabilityService;
    }

    /**
     * Generate a secure, signed verification URL valid for 48 hours
     */
    public function generateVerificationUrl(Parishioner $parishioner): string
    {
        $hash = sha1(strtolower(trim($parishioner->email)));

        return URL::temporarySignedRoute(
            'parish.verification.verify',
            Carbon::now('Asia/Manila')->addHours(48),
            [
                'id' => $parishioner->id,
                'hash' => $hash,
            ]
        );
    }

    /**
     * Execute real email delivery of the verification link to the parishioner's inbox
     *
     * @return array{success: bool, status: string, error?: string, message: string}
     */
    public function sendVerificationEmail(Parishioner $parishioner): array
    {
        $email = strtolower(trim((string) $parishioner->email));

        // 1. Deliverability validation (format, DNS/MX check, disposable check)
        $deliverability = $this->deliverabilityService->validateDeliverability($email, $parishioner->id);
        if (! $deliverability['valid']) {
            $reason = $deliverability['reason'] ?? 'Email address failed deliverability check.';

            $parishioner->update([
                'email_verification_status' => 'delivery_failed',
                'email_delivery_failed_at' => Carbon::now('Asia/Manila'),
                'email_delivery_error' => $reason,
            ]);

            EmailLog::create([
                'recipient_email' => $email,
                'recipient_name' => $parishioner->name,
                'subject' => 'Action Required: Verify Your Parishioner Email Address',
                'email_type' => 'verification_email',
                'ministry' => $parishioner->ministry,
                'status' => 'failed',
                'error_message' => $reason,
                'metadata' => ['parishioner_id' => $parishioner->id, 'step' => 'pre_send_validation'],
            ]);

            return [
                'success' => false,
                'status' => 'delivery_failed',
                'error' => $reason,
                'message' => "Deliverability check failed: {$reason}",
            ];
        }

        // Generate unique 6-digit verification code and secure verification URL
        $verificationCode = sprintf('%06d', random_int(100000, 999999));
        $parishioner->update([
            'email_verification_token' => $verificationCode,
        ]);

        $verificationUrl = $this->generateVerificationUrl($parishioner);
        $mailable = new ParishionerEmailVerificationMail($parishioner, $verificationUrl, $verificationCode);

        $emailLog = EmailLog::create([
            'recipient_email' => $email,
            'recipient_name' => $parishioner->name,
            'subject' => $mailable->envelope()->subject,
            'email_type' => 'verification_email',
            'ministry' => $parishioner->ministry,
            'status' => 'queued',
            'metadata' => [
                'parishioner_id' => $parishioner->id,
                'member_id' => $parishioner->member_id,
            ],
        ]);

        // 2. Real SMTP Transport Delivery
        try {
            Mail::to($email, $parishioner->name)->send($mailable);

            // Record pending verification on parishioner
            $parishioner->update([
                'email_verification_status' => 'pending',
                'email_verification_sent_at' => Carbon::now('Asia/Manila'),
                'email_delivery_failed_at' => null,
                'email_delivery_error' => null,
            ]);

            // Update EmailLog to sent
            $emailLog->update([
                'status' => 'sent',
                'sent_at' => Carbon::now('Asia/Manila'),
                'error_message' => null,
            ]);

            Log::info("Verification email successfully delivered to SMTP for parishioner {$parishioner->id} ({$email})");

            return [
                'success' => true,
                'status' => 'pending',
                'message' => "Verification email successfully dispatched to {$email}. Awaiting parishioner confirmation.",
                'verification_code' => $verificationCode,
            ];
        } catch (Throwable $e) {
            $errorMsg = 'SMTP delivery failure: '.$e->getMessage();
            Log::error($errorMsg, ['parishioner' => $parishioner->id, 'email' => $email]);

            $parishioner->update([
                'email_verification_status' => 'delivery_failed',
                'email_delivery_failed_at' => Carbon::now('Asia/Manila'),
                'email_delivery_error' => $errorMsg,
            ]);

            $emailLog->update([
                'status' => 'failed',
                'error_message' => $errorMsg,
            ]);

            return [
                'success' => false,
                'status' => 'delivery_failed',
                'error' => $errorMsg,
                'message' => "Email delivery failed: {$e->getMessage()}",
            ];
        }
    }

    /**
     * Resend verification email with rate limiting
     */
    public function resendVerification(Parishioner $parishioner): array
    {
        // Rate limiting: prevent spamming resend within 60 seconds
        if ($parishioner->email_verification_sent_at) {
            $sentAt = Carbon::parse($parishioner->email_verification_sent_at);
            if ($sentAt->greaterThan(now()->subSeconds(60))) {
                $secondsSinceLast = max(0, (int) now()->diffInSeconds($sentAt));
                $wait = max(1, 60 - $secondsSinceLast);

                return [
                    'success' => false,
                    'status' => $parishioner->email_verification_status,
                    'message' => "Please wait {$wait} seconds before requesting another verification email.",
                ];
            }
        }

        return $this->sendVerificationEmail($parishioner);
    }

    /**
     * Correct/change email address: resets verification status and sends a new verification link
     */
    public function correctEmail(Parishioner $parishioner, string $newEmail): array
    {
        $cleanEmail = strtolower(trim($newEmail));

        // Deliverability check on new email
        $deliverability = $this->deliverabilityService->validateDeliverability($cleanEmail, $parishioner->id);
        if (! $deliverability['valid']) {
            return [
                'success' => false,
                'status' => 'invalid',
                'message' => $deliverability['reason'] ?? 'Invalid email address.',
            ];
        }

        // Update parishioner email and reset verification
        $oldEmail = $parishioner->email;
        $parishioner->update([
            'email' => $cleanEmail,
            'email_verified_at' => null,
            'email_verified_address' => null,
            'email_verification_status' => 'pending',
            'email_delivery_error' => null,
            'email_delivery_failed_at' => null,
        ]);

        // Also synchronize linked user record
        $user = User::where('parishioner_id', $parishioner->id)
            ->orWhere('email', $oldEmail)
            ->first();

        if ($user) {
            $user->update([
                'email' => $cleanEmail,
                'email_verified_at' => null,
            ]);
        }

        ActivityLog::record(
            'CORRECT_PARISHIONER_EMAIL',
            'Parishioners Roster',
            "Updated email for {$parishioner->name} ({$parishioner->member_id}) from '{$oldEmail}' to '{$cleanEmail}'. Verification reset to pending."
        );

        // Dispatch verification email to the new address
        return $this->sendVerificationEmail($parishioner);
    }

    /**
     * Complete email ownership verification when link is clicked
     *
     * @return array{result: 'verified'|'already_verified'|'expired'|'invalid', message: string, parishioner: Parishioner|null}
     */
    public function verifyEmail(string $id, string $hash): array
    {
        $parishioner = Parishioner::find($id);
        if (! $parishioner) {
            return [
                'result' => 'invalid',
                'message' => 'Parishioner record not found.',
                'parishioner' => null,
            ];
        }

        // Check if hash matches current email (invalidates old links if email changed)
        $expectedHash = sha1(strtolower(trim($parishioner->email)));
        if (! hash_equals($expectedHash, $hash)) {
            return [
                'result' => 'invalid',
                'message' => 'This verification link is invalid or has been superseded by an updated email address.',
                'parishioner' => $parishioner,
            ];
        }

        // Check if already verified
        if ($parishioner->isEmailVerified() && $parishioner->email_verified_address === $parishioner->email) {
            return [
                'result' => 'already_verified',
                'message' => "The email address '{$parishioner->email}' is already confirmed and verified.",
                'parishioner' => $parishioner,
            ];
        }

        // Verify!
        $now = Carbon::now('Asia/Manila');
        $parishioner->update([
            'email_verification_status' => 'verified',
            'email_verified_at' => $now,
            'email_verified_address' => $parishioner->email,
            'email_delivery_error' => null,
            'email_delivery_failed_at' => null,
            'email_verification_token' => null,
        ]);

        // Synchronize linked User account
        $user = User::where('parishioner_id', $parishioner->id)
            ->orWhere('email', $parishioner->email)
            ->first();

        if ($user) {
            $user->forceFill([
                'email_verified_at' => $now,
            ])->save();
        }

        ActivityLog::record(
            'EMAIL_VERIFIED',
            'Parishioners Roster',
            "Email verified for {$parishioner->name} ({$parishioner->member_id}) at {$now->format('Y-m-d H:i:s')} [{$parishioner->email}]"
        );

        return [
            'result' => 'verified',
            'message' => "Congratulations, {$parishioner->name}! Your email address ({$parishioner->email}) has been verified.",
            'parishioner' => $parishioner,
        ];
    }

    /**
     * Complete email verification via 6-digit numeric verification code
     *
     * @return array{success: bool, result: 'verified'|'already_verified'|'expired'|'invalid', message: string, parishioner: Parishioner|null}
     */
    public function verifyByCode(string $code, ?string $idOrEmail = null): array
    {
        $cleanCode = trim($code);
        if (empty($cleanCode)) {
            return [
                'success' => false,
                'result' => 'invalid',
                'message' => 'Please enter a valid 6-digit verification code.',
                'parishioner' => null,
            ];
        }

        $query = Parishioner::query();
        if ($idOrEmail) {
            $cleanIdOrEmail = trim($idOrEmail);
            $query->where(function ($q) use ($cleanIdOrEmail) {
                $q->where('id', $cleanIdOrEmail)
                    ->orWhere('email', strtolower($cleanIdOrEmail))
                    ->orWhere('member_id', $cleanIdOrEmail);
            });
        }

        // Look for matching parishioner with this verification code
        $parishioner = (clone $query)->where('email_verification_token', $cleanCode)->first();

        // If not found with idOrEmail, or idOrEmail was not provided, look by token alone
        if (! $parishioner && ! $idOrEmail) {
            $parishioner = Parishioner::where('email_verification_token', $cleanCode)
                ->latest('email_verification_sent_at')
                ->first();
        }

        if (! $parishioner) {
            // Check if already verified
            if ($idOrEmail) {
                $cleanIdOrEmail = trim($idOrEmail);
                $already = Parishioner::where(function ($q) use ($cleanIdOrEmail) {
                    $q->where('id', $cleanIdOrEmail)
                        ->orWhere('email', strtolower($cleanIdOrEmail))
                        ->orWhere('member_id', $cleanIdOrEmail);
                })->where('email_verification_status', 'verified')->first();

                if ($already) {
                    return [
                        'success' => true,
                        'result' => 'already_verified',
                        'message' => "The email address '{$already->email}' is already confirmed and verified.",
                        'parishioner' => $already,
                    ];
                }
            }

            return [
                'success' => false,
                'result' => 'invalid',
                'message' => 'The verification code entered is invalid or has already been used.',
                'parishioner' => null,
            ];
        }

        // Check if already verified
        if ($parishioner->isEmailVerified() && $parishioner->email_verified_address === $parishioner->email) {
            return [
                'success' => true,
                'result' => 'already_verified',
                'message' => "The email address '{$parishioner->email}' is already confirmed and verified.",
                'parishioner' => $parishioner,
            ];
        }

        // Check expiration: 48 hours from email_verification_sent_at
        if ($parishioner->email_verification_sent_at) {
            $sentAt = Carbon::parse($parishioner->email_verification_sent_at);
            if ($sentAt->addHours(48)->isPast()) {
                $parishioner->update(['email_verification_status' => 'expired']);

                return [
                    'success' => false,
                    'result' => 'expired',
                    'message' => 'This verification code has expired (codes are valid for 48 hours). Please request a new verification code.',
                    'parishioner' => $parishioner,
                ];
            }
        }

        // Verify!
        $now = Carbon::now('Asia/Manila');
        $parishioner->update([
            'email_verification_status' => 'verified',
            'email_verified_at' => $now,
            'email_verified_address' => $parishioner->email,
            'email_delivery_error' => null,
            'email_delivery_failed_at' => null,
            'email_verification_token' => null,
        ]);

        // Synchronize linked User account
        $user = User::where('parishioner_id', $parishioner->id)
            ->orWhere('email', $parishioner->email)
            ->first();

        if ($user) {
            $user->forceFill([
                'email_verified_at' => $now,
            ])->save();
        }

        ActivityLog::record(
            'EMAIL_VERIFIED',
            'Parishioners Roster',
            "Email verified via 6-digit code for {$parishioner->name} ({$parishioner->member_id}) at {$now->format('Y-m-d H:i:s')} [{$parishioner->email}]"
        );

        return [
            'success' => true,
            'result' => 'verified',
            'message' => "Congratulations, {$parishioner->name}! Your email address ({$parishioner->email}) has been successfully verified.",
            'parishioner' => $parishioner,
        ];
    }
}
