<?php

namespace App\Http\Controllers;

use App\Models\Parishioner;
use App\Services\ParishionerVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class ParishionerVerificationController extends Controller
{
    protected ParishionerVerificationService $verificationService;

    public function __construct(ParishionerVerificationService $verificationService)
    {
        $this->verificationService = $verificationService;
    }

    /**
     * Public Route: Parishioner clicks email verification link in their inbox
     */
    public function verify(Request $request, string $id, string $hash): View
    {
        $ignoredQueryParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];

        // Validate signed URL (also supports relative signature behind HTTPS reverse proxies like Render)
        $hasValidSignature = $request->hasValidSignatureWhileIgnoring($ignoredQueryParams)
            || $request->hasValidSignature(false);

        if (! $hasValidSignature) {
            // Check if expired
            $expires = (int) $request->query('expires', 0);
            if ($expires > 0 && time() > $expires) {
                $p = Parishioner::find($id);
                if ($p && $p->email_verification_status === 'pending') {
                    $p->update(['email_verification_status' => 'expired']);
                }

                return view('emails.verification-result', [
                    'result' => 'expired',
                    'parishioner' => $p,
                    'message' => 'This verification link has expired (links are valid for 48 hours). Please request a new verification link.',
                ]);
            }

            return view('emails.verification-result', [
                'result' => 'invalid',
                'parishioner' => null,
                'message' => 'The verification link signature is invalid or tampered with.',
            ]);
        }

        $res = $this->verificationService->verifyEmail($id, $hash);

        return view('emails.verification-result', [
            'result' => $res['result'],
            'parishioner' => $res['parishioner'],
            'message' => $res['message'],
        ]);
    }

    /**
     * Public Route: Form to enter 6-digit verification code
     */
    public function showCodeForm(Request $request): View
    {
        return view('emails.verify-code', [
            'code' => $request->query('code', ''),
            'email' => $request->query('email', ''),
        ]);
    }

    /**
     * Public Route: Process 6-digit verification code submitted from web form
     */
    public function verifyCodeWeb(Request $request): View
    {
        $request->validate([
            'code' => 'required|string',
            'id_or_email' => 'nullable|string',
        ]);

        $code = trim((string) $request->input('code'));
        $idOrEmail = $request->input('id_or_email');

        $res = $this->verificationService->verifyByCode($code, $idOrEmail);

        return view('emails.verification-result', [
            'result' => $res['result'],
            'parishioner' => $res['parishioner'],
            'message' => $res['message'],
        ]);
    }

    /**
     * API: Verify parishioner email via 6-digit verification code
     */
    public function verifyCodeApi(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => 'required|string',
            'id' => 'nullable|string',
            'email' => 'nullable|string',
        ]);

        $code = trim((string) $validated['code']);
        $idOrEmail = $validated['id'] ?? $validated['email'] ?? null;

        $res = $this->verificationService->verifyByCode($code, $idOrEmail);

        if (! $res['success']) {
            return response()->json([
                'success' => false,
                'result' => $res['result'],
                'message' => $res['message'],
            ], 422);
        }

        $fresh = $res['parishioner'] ? $res['parishioner']->fresh() : null;

        return response()->json([
            'success' => true,
            'result' => $res['result'],
            'message' => $res['message'],
            'parishioner' => $fresh ? [
                'id' => $fresh->id,
                'memberId' => $fresh->member_id,
                'name' => $fresh->name,
                'email' => $fresh->email,
                'emailVerificationStatus' => $fresh->email_verification_status,
                'emailVerifiedAt' => $fresh->email_verified_at?->format('Y-m-d H:i:s'),
                'emailVerifiedAddress' => $fresh->email_verified_address,
                'emailVerificationSentAt' => $fresh->email_verification_sent_at?->format('Y-m-d H:i:s'),
                'emailVerificationToken' => $fresh->email_verification_token,
            ] : null,
        ]);
    }

    /**
     * Protected API: Super Admin / Admin resends verification email
     */
    public function resendVerification(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (! $user || (! $user->isSuperAdmin() && ! $user->isStaff())) {
            abort(403, 'Unauthorized: Only authorized administrators can resend verification emails.');
        }

        $parishioner = Parishioner::findOrFail($id);

        $result = $this->verificationService->resendVerification($parishioner);

        if (! $result['success'] && str_contains($result['message'] ?? '', 'Please wait')) {
            return response()->json([
                'success' => false,
                'status' => $result['status'],
                'message' => $result['message'],
            ], 429);
        }

        return response()->json([
            'success' => $result['success'],
            'status' => $result['status'],
            'message' => $result['message'],
            'error' => $result['error'] ?? null,
            'parishioner' => [
                'id' => $parishioner->id,
                'email' => $parishioner->email,
                'emailVerificationStatus' => $parishioner->fresh()->email_verification_status,
                'emailVerifiedAt' => $parishioner->fresh()->email_verified_at?->format('Y-m-d H:i:s'),
                'emailVerificationSentAt' => $parishioner->fresh()->email_verification_sent_at?->format('Y-m-d H:i:s'),
                'emailDeliveryError' => $parishioner->fresh()->email_delivery_error,
                'emailVerificationToken' => $parishioner->fresh()->email_verification_token,
            ],
        ]);
    }

    /**
     * Protected API: Super Admin / Admin corrects email address
     */
    public function correctEmail(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (! $user || (! $user->isSuperAdmin() && ! $user->isStaff())) {
            abort(403, 'Unauthorized: Only authorized administrators can correct parishioner email addresses.');
        }

        $request->validate([
            'email' => 'required|string|email|max:255',
        ]);

        $parishioner = Parishioner::findOrFail($id);
        $newEmail = $request->input('email');

        $result = $this->verificationService->correctEmail($parishioner, $newEmail);

        if (! $result['success'] && ($result['status'] ?? '') === 'invalid') {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        $fresh = $parishioner->fresh();

        return response()->json([
            'success' => $result['success'],
            'status' => $result['status'],
            'message' => $result['message'],
            'error' => $result['error'] ?? null,
            'parishioner' => [
                'id' => $fresh->id,
                'email' => $fresh->email,
                'emailVerificationStatus' => $fresh->email_verification_status,
                'emailVerifiedAt' => $fresh->email_verified_at?->format('Y-m-d H:i:s'),
                'emailVerificationSentAt' => $fresh->email_verification_sent_at?->format('Y-m-d H:i:s'),
                'emailDeliveryFailedAt' => $fresh->email_delivery_failed_at?->format('Y-m-d H:i:s'),
                'emailDeliveryError' => $fresh->email_delivery_error,
                'emailVerificationToken' => $fresh->email_verification_token,
            ],
        ]);
    }

    /**
     * Protected API: Super Admin views verification status details
     */
    public function getVerificationStatus(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $parishioner = Parishioner::findOrFail($id);

        $canViewToken = $user->isSuperAdmin() || $user->isAdmin();

        return response()->json([
            'success' => true,
            'status' => [
                'id' => $parishioner->id,
                'name' => $parishioner->name,
                'member_id' => $parishioner->member_id,
                'email' => $parishioner->email,
                'email_verification_status' => $parishioner->email_verification_status,
                'is_verified' => $parishioner->isEmailVerified(),
                'email_verified_at' => $parishioner->email_verified_at?->format('Y-m-d H:i:s'),
                'email_verified_address' => $parishioner->email_verified_address,
                'email_verification_sent_at' => $parishioner->email_verification_sent_at?->format('Y-m-d H:i:s'),
                'email_delivery_failed_at' => $parishioner->email_delivery_failed_at?->format('Y-m-d H:i:s'),
                'email_delivery_error' => $parishioner->email_delivery_error,
                'email_verification_token' => $canViewToken ? $parishioner->email_verification_token : null,
            ],
        ]);
    }

    /**
     * Authenticated Parishioner API: Verify own email address using the 6-digit code received by email
     */
    public function verifyOwnCode(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $validated = $request->validate([
            'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
        ], [
            'code.regex' => 'Please enter the exact 6-digit numeric verification code sent to your email.',
        ]);

        $parishioner = Parishioner::query()
            ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
            ->orWhere('email', strtolower(trim((string) $user->email)))
            ->first();

        if (! $parishioner) {
            return response()->json([
                'success' => false,
                'result' => 'invalid',
                'message' => 'No linked parishioner profile was found for your account.',
            ], 404);
        }

        $res = $this->verificationService->verifyByCode(trim($validated['code']), $parishioner->id);

        if (! $res['success']) {
            return response()->json([
                'success' => false,
                'result' => $res['result'],
                'message' => $res['message'],
            ], 422);
        }

        $fresh = $parishioner->fresh();

        return response()->json([
            'success' => true,
            'result' => $res['result'],
            'message' => $res['message'],
            'parishioner' => [
                'id' => $fresh->id,
                'email' => $fresh->email,
                'emailVerificationStatus' => $fresh->email_verification_status,
                'emailVerifiedAt' => $fresh->email_verified_at?->format('Y-m-d H:i:s'),
                'emailVerifiedAddress' => $fresh->email_verified_address,
                'emailVerificationSentAt' => $fresh->email_verification_sent_at?->format('Y-m-d H:i:s'),
            ],
        ]);
    }

    /**
     * Authenticated Parishioner API: Resend verification code to own registered email address
     */
    public function resendOwnVerification(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $parishioner = Parishioner::query()
            ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
            ->orWhere('email', strtolower(trim((string) $user->email)))
            ->first();

        if (! $parishioner) {
            return response()->json([
                'success' => false,
                'message' => 'No linked parishioner profile was found for your account.',
            ], 404);
        }

        if ($parishioner->isEmailVerified() && $parishioner->email_verified_address === $parishioner->email) {
            return response()->json([
                'success' => true,
                'status' => 'verified',
                'message' => "Your email address ({$parishioner->email}) is already verified.",
            ]);
        }

        $result = $this->verificationService->resendVerification($parishioner);

        if (! $result['success'] && str_contains($result['message'] ?? '', 'Please wait')) {
            return response()->json([
                'success' => false,
                'status' => $result['status'],
                'message' => $result['message'],
            ], 429);
        }

        $fresh = $parishioner->fresh();

        return response()->json([
            'success' => $result['success'],
            'status' => $result['status'],
            'message' => $result['success']
                ? "A fresh 6-digit verification code has been sent to {$fresh->email}. Please check your inbox (and Spam folder)."
                : ($result['message'] ?? 'Unable to send verification email at this time.'),
            'parishioner' => [
                'id' => $fresh->id,
                'email' => $fresh->email,
                'emailVerificationStatus' => $fresh->email_verification_status,
                'emailVerificationSentAt' => $fresh->email_verification_sent_at?->format('Y-m-d H:i:s'),
                'emailDeliveryError' => $fresh->email_delivery_error,
            ],
        ], $result['success'] ? 200 : 500);
    }
}
