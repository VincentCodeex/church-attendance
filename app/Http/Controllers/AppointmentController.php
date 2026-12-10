<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Appointment;
use App\Models\AppointmentSlot;
use App\Models\AppointmentType;
use App\Models\Parishioner;
use App\Services\ParishNotificationService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AppointmentController extends Controller
{
    public const DEFAULT_SLOTS = [
        '08:30',
        '09:30',
        '10:30',
        '13:30',
        '14:30',
        '15:30',
        '16:30',
    ];

    protected function canManage(Request $request): bool
    {
        $user = $request->user();

        return $user && ($user->isAdmin() || $user->isStaff() || $user->can('manage-appointments'));
    }

    public function types(Request $request): JsonResponse
    {
        if (! $request->user()) {
            abort(401, 'Unauthenticated');
        }

        $types = AppointmentType::where('is_active', true)->orderBy('id')->get();

        return response()->json([
            'status' => 'success',
            'types' => $types,
        ]);
    }

    public function updateType(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized');
        }

        $type = AppointmentType::findOrFail($id);
        $validated = $request->validate([
            'daily_limit' => 'required|integer|min:1|max:100',
            'duration_minutes' => 'nullable|integer|min:10|max:240',
            'is_active' => 'nullable|boolean',
        ]);

        $type->update([
            'daily_limit' => $validated['daily_limit'],
            'duration_minutes' => $validated['duration_minutes'] ?? $type->duration_minutes,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $type->is_active,
        ]);

        ActivityLog::record('UPDATE_APPOINTMENT_LIMIT', 'Parish Appointments', "Updated daily limit for {$type->name} to {$type->daily_limit}.");

        return response()->json(['status' => 'success', 'type' => $type]);
    }

    /**
     * Check available dates & time slots for a specific date and appointment type (prevents double booking)
     */
    public function availability(Request $request): JsonResponse
    {
        if (! $request->user()) {
            abort(401, 'Unauthenticated');
        }

        $validated = $request->validate([
            'date' => 'required|date_format:Y-m-d',
            'appointment_type_id' => 'required|integer|exists:appointment_types,id',
        ]);

        $date = $validated['date'];
        $type = AppointmentType::findOrFail($validated['appointment_type_id']);
        $dayOfWeek = Carbon::parse($date)->dayOfWeek;

        // Check if date or specific slots are blocked by parish office
        $blockedSlots = AppointmentSlot::query()
            ->where('is_blocked', true)
            ->where(function ($q) use ($date, $dayOfWeek) {
                $q->whereDate('specific_date', $date)
                    ->orWhere(function ($dq) use ($dayOfWeek) {
                        $dq->whereNull('specific_date')->where('day_of_week', $dayOfWeek);
                    });
            })
            ->pluck('start_time')
            ->all();

        // Booked active appointments on that date (approved or pending occupy the slot to prevent double booking)
        $bookedTimes = Appointment::query()
            ->whereDate('appointment_date', $date)
            ->whereIn('status', ['pending', 'approved', 'rescheduled'])
            ->pluck('start_time')
            ->all();

        $dailyCountForType = Appointment::query()
            ->whereDate('appointment_date', $date)
            ->where('appointment_type_id', $type->id)
            ->whereIn('status', ['pending', 'approved', 'rescheduled'])
            ->count();

        $dailyLimitReached = $dailyCountForType >= $type->daily_limit;

        $slots = collect(self::DEFAULT_SLOTS)->map(function (string $time) use ($blockedSlots, $bookedTimes, $dailyLimitReached) {
            $isBlocked = in_array($time, $blockedSlots, true) || in_array('ALL', $blockedSlots, true);
            $isBooked = in_array($time, $bookedTimes, true);

            return [
                'time' => $time,
                'available' => ! $isBlocked && ! $isBooked && ! $dailyLimitReached,
                'reason' => $dailyLimitReached
                    ? 'Daily limit reached'
                    : ($isBlocked ? 'Unavailable / Blocked' : ($isBooked ? 'Already booked' : 'Available')),
            ];
        })->values();

        return response()->json([
            'status' => 'success',
            'date' => $date,
            'daily_count' => $dailyCountForType,
            'daily_limit' => $type->daily_limit,
            'daily_limit_reached' => $dailyLimitReached,
            'slots' => $slots,
        ]);
    }

    public function blockSlot(Request $request): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized');
        }

        $validated = $request->validate([
            'specific_date' => 'required|date_format:Y-m-d|after_or_equal:today',
            'start_time' => ['required', 'string', 'regex:/^(ALL|\d{2}:\d{2})$/'],
            'notes' => 'nullable|string|max:255',
        ], [
            'specific_date.after_or_equal' => 'Cannot block a past date.',
            'start_time.regex' => 'Time slot must be in HH:MM format or ALL.',
        ]);

        $slot = AppointmentSlot::create([
            'specific_date' => $validated['specific_date'],
            'start_time' => $validated['start_time'],
            'end_time' => $validated['start_time'],
            'max_bookings' => 0,
            'is_blocked' => true,
            'notes' => $validated['notes'] ?? 'Blocked by Parish Office',
        ]);

        ActivityLog::record('BLOCK_APPOINTMENT_SLOT', 'Parish Appointments', "Blocked slot {$slot->specific_date?->format('Y-m-d')} {$slot->start_time}.");

        return response()->json(['status' => 'success', 'slot' => $slot], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $isManager = $this->canManage($request);
        $query = Appointment::with(['appointmentType', 'parishioner', 'reviewer'])
            ->orderByDesc('appointment_date')
            ->orderBy('start_time');

        // Parishioners strictly see ONLY their own appointment requests (RA 10173 privacy isolation)
        if (! $isManager) {
            $query->where(function ($q) use ($user) {
                $q->where('user_id', $user->id);
                if ($user->parishioner_id) {
                    $q->orWhere('parishioner_id', $user->parishioner_id);
                }
            });
        }

        if ($status = trim((string) $request->query('status', ''))) {
            if ($status !== 'All') {
                $query->where('status', $status);
            }
        }

        if ($typeId = $request->query('appointment_type_id')) {
            if ($typeId !== 'All') {
                $query->where('appointment_type_id', (int) $typeId);
            }
        }

        $appointments = $query->get()->map(fn (Appointment $a) => $this->formatAppointment($a));
        $types = AppointmentType::where('is_active', true)->orderBy('id')->get();
        $blockedSlots = AppointmentSlot::where('is_blocked', true)
            ->whereDate('specific_date', '>=', now()->toDateString())
            ->orderBy('specific_date')
            ->get();

        return response()->json([
            'status' => 'success',
            'appointments' => $appointments,
            'types' => $types,
            'blocked_slots' => $blockedSlots,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $request->merge([
            'details' => trim((string) $request->input('details', '')),
            'requester_phone' => $request->filled('requester_phone')
                ? preg_replace('/[^\d]/', '', (string) $request->input('requester_phone'))
                : null,
        ]);

        $validated = $request->validate([
            'appointment_type_id' => 'required|integer|exists:appointment_types,id',
            'appointment_date' => 'required|date_format:Y-m-d|after_or_equal:today',
            'start_time' => 'required|date_format:H:i',
            'details' => 'required|string|min:5|max:2000',
            'requester_phone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'document' => 'nullable|file|mimes:pdf,jpg,jpeg,png,doc,docx|max:10240',
        ], [
            'appointment_date.after_or_equal' => 'Appointment date must be today or a future date.',
            'start_time.date_format' => 'Appointment time must use a valid 24-hour HH:MM slot.',
            'details.min' => 'Please provide at least 5 characters describing your appointment request.',
            'requester_phone.regex' => 'Contact phone must be an 11-digit Philippine mobile number starting with 09.',
        ]);

        $type = AppointmentType::findOrFail($validated['appointment_type_id']);
        $parishioner = Parishioner::query()
            ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
            ->orWhere('email', strtolower(trim((string) $user->email)))
            ->first();

        $documentPath = null;
        $documentName = null;
        if ($request->hasFile('document')) {
            $documentName = $request->file('document')->getClientOriginalName();
            // Store privately outside public webroot (RA 10173 document protection)
            $documentPath = $request->file('document')->store('private/appointments');
        }

        try {
            $appointment = DB::transaction(function () use ($validated, $type, $user, $parishioner, $documentPath, $documentName) {
                $date = $validated['appointment_date'];
                $time = $validated['start_time'];

                // 1. Check blocked slot
                $isBlocked = AppointmentSlot::where('is_blocked', true)
                    ->whereDate('specific_date', $date)
                    ->whereIn('start_time', [$time, 'ALL'])
                    ->exists();

                if ($isBlocked) {
                    throw new \RuntimeException('Selected time slot is unavailable or blocked by the parish office.');
                }

                // 2. Strict double-booking prevention
                $conflict = Appointment::whereDate('appointment_date', $date)
                    ->where('start_time', $time)
                    ->whereIn('status', ['pending', 'approved', 'rescheduled'])
                    ->lockForUpdate()
                    ->exists();

                if ($conflict) {
                    throw new \RuntimeException("The time slot {$date} at {$time} is already reserved. Please select another available schedule.");
                }

                // 3. Daily limit check per appointment type
                $dailyCount = Appointment::whereDate('appointment_date', $date)
                    ->where('appointment_type_id', $type->id)
                    ->whereIn('status', ['pending', 'approved', 'rescheduled'])
                    ->count();

                if ($dailyCount >= $type->daily_limit) {
                    throw new \RuntimeException("Daily booking limit ({$type->daily_limit}) reached for {$type->name} on {$date}. Please choose another date.");
                }

                $endTime = Carbon::createFromFormat('H:i', $time)->addMinutes($type->duration_minutes)->format('H:i');
                $ref = 'APT-'.date('Y').'-'.str_pad((string) ((Appointment::max('id') ?? 0) + 1), 4, '0', STR_PAD_LEFT);
                while (Appointment::where('reference_code', $ref)->exists()) {
                    $ref = 'APT-'.date('Y').'-'.str_pad((string) rand(1000, 9999), 4, '0', STR_PAD_LEFT);
                }

                return Appointment::create([
                    'reference_code' => $ref,
                    'appointment_type_id' => $type->id,
                    'parishioner_id' => $parishioner?->id,
                    'user_id' => $user->id,
                    'requester_name' => $parishioner?->name ?? $user->name,
                    'requester_email' => $parishioner?->email ?? $user->email,
                    'requester_phone' => $validated['requester_phone'] ?? $parishioner?->phone,
                    'appointment_date' => $date,
                    'start_time' => $time,
                    'end_time' => $endTime,
                    'details' => trim($validated['details']),
                    'document_path' => $documentPath,
                    'document_name' => $documentName,
                    'status' => 'pending', // Always pending until authorized parish staff approves!
                ]);
            });
        } catch (\RuntimeException $e) {
            if ($documentPath) {
                Storage::delete($documentPath);
            }

            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }

        // Notify parish office in-app
        app(ParishNotificationService::class)->notifyUser(
            userId: null,
            title: "New Appointment Request: {$type->name}",
            message: "{$appointment->requester_name} requested {$type->name} on {$appointment->appointment_date?->format('Y-m-d')} at {$appointment->start_time} (Ref: {$appointment->reference_code}).",
            category: 'appointment',
            type: 'info',
            link: '/dashboard',
            sendEmail: false,
        );

        ActivityLog::record(
            'REQUEST_APPOINTMENT',
            'Parish Appointments',
            "Submitted appointment request {$appointment->reference_code} ({$type->name}) for {$appointment->appointment_date?->format('Y-m-d')} {$appointment->start_time}."
        );

        return response()->json([
            'status' => 'success',
            'message' => "Appointment request {$appointment->reference_code} submitted and is Pending approval by the Parish Office.",
            'appointment' => $this->formatAppointment($appointment->load(['appointmentType', 'parishioner', 'reviewer'])),
        ], 201);
    }

    /**
     * Admin/Staff/Priest reviews an appointment (approve, reject, reschedule, complete)
     */
    public function review(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized: Only parish staff, parish priest, or administrators can review appointments.');
        }

        $appointment = Appointment::with('appointmentType')->findOrFail($id);

        $validated = $request->validate([
            'status' => 'required|string|in:approved,rejected,rescheduled,completed,cancelled',
            'admin_notes' => 'nullable|string|max:1500',
            'suggested_date' => 'nullable|date_format:Y-m-d',
            'suggested_time' => 'nullable|string|max:10',
        ]);

        $newStatus = $validated['status'];

        // Prevent approving or rescheduling into an already-approved slot
        if (in_array($newStatus, ['approved', 'rescheduled'], true)) {
            $targetDate = ($newStatus === 'rescheduled' && ! empty($validated['suggested_date']))
                ? $validated['suggested_date']
                : $appointment->appointment_date->format('Y-m-d');
            $targetTime = ($newStatus === 'rescheduled' && ! empty($validated['suggested_time']))
                ? $validated['suggested_time']
                : $appointment->start_time;

            $conflict = Appointment::where('id', '!=', $appointment->id)
                ->whereDate('appointment_date', $targetDate)
                ->where('start_time', $targetTime)
                ->where('status', 'approved')
                ->exists();

            if ($conflict) {
                return response()->json([
                    'status' => 'error',
                    'message' => "Cannot confirm {$targetDate} at {$targetTime}: another appointment is already approved for that exact slot.",
                ], 422);
            }

            if ($newStatus === 'rescheduled' && ! empty($validated['suggested_date']) && ! empty($validated['suggested_time'])) {
                $appointment->appointment_date = $validated['suggested_date'];
                $appointment->start_time = $validated['suggested_time'];
            }
        }

        $appointment->status = $newStatus;
        $appointment->admin_notes = $validated['admin_notes'] ?? $appointment->admin_notes;
        $appointment->suggested_date = $validated['suggested_date'] ?? $appointment->suggested_date;
        $appointment->suggested_time = $validated['suggested_time'] ?? $appointment->suggested_time;
        $appointment->reviewed_by = $request->user()->id;
        $appointment->reviewed_at = Carbon::now('Asia/Manila');
        $appointment->save();

        // Notify the requesting parishioner (in-app + genuine email dispatch)
        $statusLabel = ucfirst($newStatus);
        $notifResult = app(ParishNotificationService::class)->notifyUser(
            userId: $appointment->user_id,
            title: "Appointment {$statusLabel}: {$appointment->appointmentType?->name}",
            message: "Your parish appointment ({$appointment->reference_code}) for {$appointment->appointmentType?->name} has been marked as {$statusLabel}.".($appointment->admin_notes ? "\n\nOffice Note: {$appointment->admin_notes}" : ''),
            category: 'appointment',
            type: $newStatus === 'approved' ? 'success' : ($newStatus === 'rejected' ? 'warning' : 'info'),
            link: '/parishioner/dashboard',
            sendEmail: ! empty($appointment->requester_email),
            recipientEmail: $appointment->requester_email,
            recipientName: $appointment->requester_name,
            emailDetails: [
                'Reference Code' => $appointment->reference_code,
                'Category' => $appointment->appointmentType?->name ?? 'Parish Appointment',
                'Schedule Date' => $appointment->appointment_date?->format('F j, Y') ?? '',
                'Schedule Time' => $appointment->start_time,
                'Status' => strtoupper($newStatus),
            ],
        );

        ActivityLog::record(
            'REVIEW_APPOINTMENT',
            'Parish Appointments',
            "Marked appointment {$appointment->reference_code} as {$statusLabel}."
        );

        return response()->json([
            'status' => 'success',
            'message' => "Appointment {$appointment->reference_code} marked as {$statusLabel}.",
            'email_sent' => $notifResult['email_sent'],
            'email_error' => $notifResult['email_error'],
            'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer'])),
        ]);
    }

    /**
     * Parishioner cancels or requests reschedule of their own pending/approved appointment
     */
    public function cancelOrRescheduleOwn(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $appointment = Appointment::findOrFail($id);

        // Strict ownership check (prevent IDOR)
        $isOwner = $appointment->user_id === $user->id
            || ($user->parishioner_id && $appointment->parishioner_id === $user->parishioner_id);
        if (! $isOwner && ! $this->canManage($request)) {
            abort(403, 'Unauthorized: You may only manage your own appointment requests.');
        }

        if (in_array($appointment->status, ['completed', 'cancelled'], true)) {
            return response()->json([
                'status' => 'error',
                'message' => "Appointment is already {$appointment->status} and cannot be modified.",
            ], 422);
        }

        $validated = $request->validate([
            'action' => 'required|string|in:cancel,request_reschedule',
            'suggested_date' => 'nullable|date_format:Y-m-d|after_or_equal:today',
            'suggested_time' => 'nullable|string|max:10',
            'notes' => 'nullable|string|max:500',
        ]);

        if ($validated['action'] === 'cancel') {
            $appointment->update([
                'status' => 'cancelled',
                'admin_notes' => trim(($appointment->admin_notes ? $appointment->admin_notes."\n" : '').'Cancelled by parishioner'.(! empty($validated['notes']) ? ": {$validated['notes']}" : '')),
            ]);
            ActivityLog::record('CANCEL_APPOINTMENT', 'Parish Appointments', "Parishioner cancelled appointment {$appointment->reference_code}.");

            return response()->json([
                'status' => 'success',
                'message' => "Appointment {$appointment->reference_code} cancelled.",
                'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer'])),
            ]);
        }

        // Reschedule request sets status back to pending for staff re-approval
        $appointment->update([
            'status' => 'pending',
            'suggested_date' => $validated['suggested_date'] ?? null,
            'suggested_time' => $validated['suggested_time'] ?? null,
            'details' => trim($appointment->details."\n[Reschedule Request: ".($validated['suggested_date'] ?? '').' '.($validated['suggested_time'] ?? '').(! empty($validated['notes']) ? " - {$validated['notes']}" : '').']'),
        ]);

        ActivityLog::record('RESCHEDULE_REQUEST', 'Parish Appointments', "Parishioner requested reschedule for {$appointment->reference_code}.");

        return response()->json([
            'status' => 'success',
            'message' => 'Reschedule request submitted for parish office approval.',
            'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer'])),
        ]);
    }

    /**
     * Secure Private Document Download (RA 10173 compliant: only owner or authorized staff)
     */
    public function downloadDocument(Request $request, int $id): StreamedResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $appointment = Appointment::findOrFail($id);
        $isOwner = $appointment->user_id === $user->id
            || ($user->parishioner_id && $appointment->parishioner_id === $user->parishioner_id);

        if (! $isOwner && ! $this->canManage($request)) {
            abort(403, 'Unauthorized: Protected parish document.');
        }

        if (! $appointment->document_path || ! Storage::exists($appointment->document_path)) {
            abort(404, 'Supporting document not found.');
        }

        ActivityLog::record('DOWNLOAD_APPOINTMENT_DOCUMENT', 'Parish Appointments', "Accessed supporting document for {$appointment->reference_code}.");

        return Storage::download($appointment->document_path, $appointment->document_name ?: basename($appointment->document_path));
    }

    protected function formatAppointment(Appointment $a): array
    {
        return [
            'id' => $a->id,
            'reference_code' => $a->reference_code,
            'appointment_type_id' => $a->appointment_type_id,
            'appointment_type_name' => $a->appointmentType?->name ?? 'Parish Service',
            'parishioner_id' => $a->parishioner_id,
            'requester_name' => $a->requester_name,
            'requester_email' => $a->requester_email,
            'requester_phone' => $a->requester_phone,
            'appointment_date' => $a->appointment_date?->format('Y-m-d'),
            'start_time' => $a->start_time,
            'end_time' => $a->end_time,
            'details' => $a->details,
            'has_document' => ! empty($a->document_path),
            'document_name' => $a->document_name,
            'document_download_url' => ! empty($a->document_path) ? url("/api/parish/appointments/{$a->id}/document") : null,
            'status' => $a->status,
            'suggested_date' => $a->suggested_date?->format('Y-m-d'),
            'suggested_time' => $a->suggested_time,
            'admin_notes' => $a->admin_notes,
            'reviewed_by_name' => $a->reviewer?->name,
            'reviewed_at' => $a->reviewed_at?->format('Y-m-d H:i'),
            'created_at' => $a->created_at?->format('Y-m-d H:i'),
        ];
    }
}
