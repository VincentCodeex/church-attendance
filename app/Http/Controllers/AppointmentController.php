<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Appointment;
use App\Models\AppointmentSlot;
use App\Models\AppointmentType;
use App\Models\Parishioner;
use App\Models\User;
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

        return $user && ($user->isSuperAdmin() || $user->can('manage-appointments') || $user->can('approve-appointments'));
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

        $bookedTimes = Appointment::query()
            ->whereDate('appointment_date', $date)
            ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
            ->pluck('start_time')
            ->all();

        $dailyCountForType = Appointment::query()
            ->whereDate('appointment_date', $date)
            ->where('appointment_type_id', $type->id)
            ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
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
            'specific_date' => 'required|date_format:Y-m-d',
            'start_time' => 'required|string|max:10',
            'notes' => 'nullable|string|max:255',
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
        if (
            ! $user->isSuperAdmin()
            && ! $user->can('view-appointments')
            && ! $user->can('request-appointments')
            && ! $user->can('manage-appointments')
            && ! $user->can('approve-appointments')
        ) {
            abort(403, 'Unauthorized: Permission to access appointments is required.');
        }

        $isManager = $this->canManage($request);
        $query = Appointment::with(['appointmentType', 'parishioner', 'reviewer', 'assignedPersonnel', 'assignedStaff'])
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
        } elseif ($request->query('scope') === 'assigned_to_me') {
            $query->where('assigned_personnel_id', $user->id);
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

        // Assignable personnel: designated Parish Priest(s) (Super Admin with is_parish_priest=true) + Staff/authorized office personnel
        $assignablePersonnel = $isManager
            ? User::where('status', 'active')
                ->where(function ($q) {
                    $q->where('is_parish_priest', true)
                        ->orWhere('can_handle_appointments', true)
                        ->orWhere('role', 'staff');
                })
                ->orderByDesc('is_parish_priest')
                ->orderBy('name')
                ->get()
                ->filter(fn (User $u) => $u->isParishPriest() || $u->isStaff())
                ->map(fn (User $u) => [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'is_parish_priest' => $u->isParishPriest(),
                    'label' => $u->isParishPriest() ? 'Parish Priest' : ($u->isSuperAdmin() ? 'Super Admin' : 'Parish Staff'),
                ])
                ->values()
                ->all()
            : [];

        return response()->json([
            'status' => 'success',
            'appointments' => $appointments,
            'types' => $types,
            'blocked_slots' => $blockedSlots,
            'assignable_personnel' => $assignablePersonnel,
            'current_user_id' => $user->id,
            'is_parish_priest' => $user->isParishPriest(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isSuperAdmin() && ! $user->can('request-appointments') && ! $user->can('manage-appointments')) {
            abort(403, 'Unauthorized: Permission to request appointments is required.');
        }

        $validated = $request->validate([
            'appointment_type_id' => 'required|integer|exists:appointment_types,id',
            'appointment_date' => 'required|date_format:Y-m-d|after_or_equal:today',
            'start_time' => 'required|string|max:10',
            'purpose' => 'nullable|string|max:255',
            'location' => 'nullable|string|max:255',
            'details' => 'required|string|min:5|max:2000',
            'requester_phone' => 'nullable|string|max:30',
            'document' => 'nullable|file|mimes:pdf,jpg,jpeg,png,doc,docx|max:10240',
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
                    ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
                    ->lockForUpdate()
                    ->exists();

                if ($conflict) {
                    throw new \RuntimeException("The time slot {$date} at {$time} is already reserved. Please select another available schedule.");
                }

                // 3. Daily limit check per appointment type
                $dailyCount = Appointment::whereDate('appointment_date', $date)
                    ->where('appointment_type_id', $type->id)
                    ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
                    ->count();

                if ($dailyCount >= $type->daily_limit) {
                    throw new \RuntimeException("Daily booking limit ({$type->daily_limit}) reached for {$type->name} on {$date}. Please choose another date.");
                }

                $endTime = Carbon::createFromFormat('H:i', $time)->addMinutes($type->duration_minutes)->format('H:i');
                $ref = 'APT-'.date('Y').'-'.str_pad((string) ((Appointment::max('id') ?? 0) + 1), 4, '0', STR_PAD_LEFT);
                while (Appointment::where('reference_code', $ref)->exists()) {
                    $ref = 'APT-'.date('Y').'-'.str_pad((string) rand(1000, 9999), 4, '0', STR_PAD_LEFT);
                }

                $record = Appointment::create([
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
                    'purpose' => ! empty($validated['purpose']) ? trim($validated['purpose']) : $type->name,
                    'location' => ! empty($validated['location']) ? trim($validated['location']) : 'Parish Office',
                    'details' => trim($validated['details']),
                    'document_path' => $documentPath,
                    'document_name' => $documentName,
                    'status' => 'pending',
                ]);

                DB::afterCommit(function () use ($record, $type, $user) {
                    app(ParishNotificationService::class)->notifyRoles(
                        roles: ['Super Admin', 'Staff'],
                        title: "New Appointment Request: {$type->name}",
                        message: "{$record->requester_name} requested {$type->name} on {$record->appointment_date?->format('Y-m-d')} at {$record->start_time} (Ref: {$record->reference_code}).",
                        category: 'appointment',
                        type: 'info',
                        link: '/dashboard?portal=appointments',
                        dedupePrefix: "apt-new:{$record->id}",
                        excludeUserId: $user->id,
                    );
                });

                return $record;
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

        ActivityLog::record(
            'REQUEST_APPOINTMENT',
            'Parish Appointments',
            "Submitted appointment request {$appointment->reference_code} ({$type->name}) for {$appointment->appointment_date?->format('Y-m-d')} {$appointment->start_time}."
        );

        return response()->json([
            'status' => 'success',
            'message' => "Appointment request {$appointment->reference_code} submitted and is Pending approval by the Parish Office.",
            'appointment' => $this->formatAppointment($appointment->load(['appointmentType', 'parishioner', 'reviewer', 'assignedPersonnel', 'assignedStaff'])),
        ], 201);
    }

    /**
     * Dedicated Appointment Personnel Assignment (e.g. Staff assigns appointment to Parish Priest Super Admin)
     */
    public function assign(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized: Only authorized Staff or Super Admin can assign appointments.');
        }

        $appointment = Appointment::with(['appointmentType', 'assignedPersonnel'])->findOrFail($id);

        $validated = $request->validate([
            'assigned_personnel_id' => 'required|integer|exists:users,id',
            'location' => 'nullable|string|max:255',
            'admin_notes' => 'nullable|string|max:1500',
            'status' => 'nullable|string|in:pending,under_review,approved,rescheduled',
        ]);

        $personnel = User::findOrFail($validated['assigned_personnel_id']);
        if (! $personnel->isActive() || ! $personnel->canBeAssignedAppointments()) {
            return response()->json([
                'status' => 'error',
                'message' => "{$personnel->name} is not designated as authorized Parish Priest or appointment personnel.",
            ], 422);
        }

        // Conflict Detection for assigned personnel's schedule
        $conflict = $this->findPersonnelConflict(
            $personnel->id,
            $appointment->appointment_date->format('Y-m-d'),
            $appointment->start_time,
            $appointment->id
        );

        if ($conflict) {
            return response()->json([
                'status' => 'error',
                'conflict' => true,
                'message' => "Schedule conflict: {$personnel->name} already has appointment {$conflict->reference_code} ({$conflict->appointmentType?->name}) on {$conflict->appointment_date?->format('Y-m-d')} at {$conflict->start_time}.",
                'conflicting_appointment' => [
                    'id' => $conflict->id,
                    'reference_code' => $conflict->reference_code,
                    'date' => $conflict->appointment_date?->format('Y-m-d'),
                    'start_time' => $conflict->start_time,
                    'requester_name' => $conflict->requester_name,
                ],
            ], 409);
        }

        $previousAssigneeId = $appointment->assigned_personnel_id;
        $nextStatus = $validated['status'] ?? ($appointment->status === 'pending' ? 'under_review' : $appointment->status);

        DB::transaction(function () use ($appointment, $personnel, $validated, $nextStatus, $previousAssigneeId, $request) {
            $appointment->update([
                'assigned_personnel_id' => $personnel->id,
                'assigned_staff_id' => $request->user()->id,
                'assigned_at' => Carbon::now('Asia/Manila'),
                'location' => ! empty($validated['location']) ? trim($validated['location']) : ($appointment->location ?: ($personnel->isParishPriest() ? 'Parish Rectory / Priest Office' : 'Parish Office')),
                'admin_notes' => $validated['admin_notes'] ?? $appointment->admin_notes,
                'status' => $nextStatus,
            ]);

            if ((int) $previousAssigneeId !== (int) $personnel->id) {
                DB::afterCommit(function () use ($appointment, $personnel, $request) {
                    app(ParishNotificationService::class)->notifyUser(
                        userId: $personnel->id,
                        title: "Appointment Assigned to You: {$appointment->appointmentType?->name}",
                        message: "{$request->user()->name} assigned {$appointment->requester_name}'s appointment ({$appointment->reference_code}) on {$appointment->appointment_date?->format('F j, Y')} at {$appointment->start_time} to you.",
                        category: 'appointment',
                        type: 'info',
                        link: '/dashboard?portal=appointments',
                        dedupeKey: "apt-assign:{$appointment->id}:p{$personnel->id}",
                    );
                });
            }
        });

        ActivityLog::record(
            'ASSIGN_APPOINTMENT',
            'Parish Appointments',
            "Assigned appointment {$appointment->reference_code} to {$personnel->name}."
        );

        return response()->json([
            'status' => 'success',
            'message' => "Appointment {$appointment->reference_code} assigned to {$personnel->name}.",
            'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer', 'assignedPersonnel', 'assignedStaff'])),
        ]);
    }

    /**
     * Admin/Staff/Priest reviews an appointment (under_review, approve, reject, reschedule, complete, cancel)
     */
    public function review(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized: Only parish staff, parish priest, or administrators can review appointments.');
        }

        $appointment = Appointment::with(['appointmentType', 'assignedPersonnel'])->findOrFail($id);

        $validated = $request->validate([
            'status' => 'required|string|in:under_review,approved,rejected,rescheduled,completed,cancelled',
            'admin_notes' => 'nullable|string|max:1500',
            'suggested_date' => 'nullable|date_format:Y-m-d',
            'suggested_time' => 'nullable|string|max:10',
            'assigned_personnel_id' => 'nullable|integer|exists:users,id',
            'location' => 'nullable|string|max:255',
        ]);

        $newStatus = $validated['status'];
        $assigneeId = array_key_exists('assigned_personnel_id', $validated) && $validated['assigned_personnel_id']
            ? (int) $validated['assigned_personnel_id']
            : $appointment->assigned_personnel_id;

        if ($assigneeId) {
            $assignee = User::find($assigneeId);
            if (! $assignee || ! $assignee->isActive() || ! $assignee->canBeAssignedAppointments()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Selected personnel is not designated to handle parish appointments.',
                ], 422);
            }
        }

        $targetDate = ($newStatus === 'rescheduled' && ! empty($validated['suggested_date']))
            ? $validated['suggested_date']
            : $appointment->appointment_date->format('Y-m-d');
        $targetTime = ($newStatus === 'rescheduled' && ! empty($validated['suggested_time']))
            ? $validated['suggested_time']
            : $appointment->start_time;

        // Prevent approving or rescheduling into a conflicting slot or personnel double-booking
        if (in_array($newStatus, ['approved', 'rescheduled'], true)) {
            $slotConflict = Appointment::where('id', '!=', $appointment->id)
                ->whereDate('appointment_date', $targetDate)
                ->where('start_time', $targetTime)
                ->where('status', 'approved')
                ->first();

            if ($slotConflict) {
                return response()->json([
                    'status' => 'error',
                    'conflict' => true,
                    'message' => "Cannot confirm {$targetDate} at {$targetTime}: appointment {$slotConflict->reference_code} is already approved for that slot.",
                ], 409);
            }

            if ($assigneeId) {
                $personnelConflict = $this->findPersonnelConflict($assigneeId, $targetDate, $targetTime, $appointment->id);
                if ($personnelConflict) {
                    $assigneeName = User::find($assigneeId)?->name ?? 'Assigned personnel';

                    return response()->json([
                        'status' => 'error',
                        'conflict' => true,
                        'message' => "Schedule conflict: {$assigneeName} already has appointment {$personnelConflict->reference_code} on {$targetDate} at {$targetTime}.",
                    ], 409);
                }
            }
        }

        $previousAssigneeId = $appointment->assigned_personnel_id;
        $notifResult = ['email_sent' => false, 'email_error' => null];
        $statusLabel = ucwords(str_replace('_', ' ', $newStatus));

        DB::transaction(function () use (
            $appointment,
            $validated,
            $newStatus,
            $assigneeId,
            $previousAssigneeId,
            $statusLabel,
            $request,
            &$notifResult
        ) {
            if ($newStatus === 'rescheduled' && ! empty($validated['suggested_date']) && ! empty($validated['suggested_time'])) {
                $appointment->appointment_date = $validated['suggested_date'];
                $appointment->start_time = $validated['suggested_time'];
            }

            $appointment->status = $newStatus;
            $appointment->admin_notes = $validated['admin_notes'] ?? $appointment->admin_notes;
            $appointment->suggested_date = $validated['suggested_date'] ?? $appointment->suggested_date;
            $appointment->suggested_time = $validated['suggested_time'] ?? $appointment->suggested_time;
            if (! empty($validated['location'])) {
                $appointment->location = trim($validated['location']);
            }
            if ($assigneeId) {
                $appointment->assigned_personnel_id = $assigneeId;
                if ((int) $previousAssigneeId !== (int) $assigneeId) {
                    $appointment->assigned_at = Carbon::now('Asia/Manila');
                }
            }
            $appointment->reviewed_by = $request->user()->id;
            $appointment->assigned_staff_id = $request->user()->id;
            $appointment->reviewed_at = Carbon::now('Asia/Manila');
            $appointment->save();

            DB::afterCommit(function () use ($appointment, $assigneeId, $previousAssigneeId, $newStatus, $statusLabel, $request, &$notifResult) {
                $notifier = app(ParishNotificationService::class);

                // 1. Notify newly assigned Parish Priest / personnel
                if ($assigneeId && (int) $previousAssigneeId !== (int) $assigneeId && (int) $assigneeId !== (int) $request->user()->id) {
                    $notifier->notifyUser(
                        userId: $assigneeId,
                        title: "Appointment Assigned to You: {$appointment->appointmentType?->name}",
                        message: "{$request->user()->name} assigned {$appointment->requester_name}'s appointment ({$appointment->reference_code}) on {$appointment->appointment_date?->format('F j, Y')} at {$appointment->start_time} to you.",
                        category: 'appointment',
                        type: 'info',
                        link: '/dashboard?portal=appointments',
                        dedupeKey: "apt-assign:{$appointment->id}:p{$assigneeId}",
                    );
                } elseif ($assigneeId && in_array($newStatus, ['rescheduled', 'cancelled'], true) && (int) $assigneeId !== (int) $request->user()->id) {
                    // Notify already-assigned personnel about reschedule/cancellation
                    $notifier->notifyUser(
                        userId: $assigneeId,
                        title: "Assigned Appointment {$statusLabel}: {$appointment->reference_code}",
                        message: "Appointment {$appointment->reference_code} ({$appointment->requester_name}) was marked {$statusLabel} for {$appointment->appointment_date?->format('F j, Y')} at {$appointment->start_time}.",
                        category: 'appointment',
                        type: 'warning',
                        link: '/dashboard?portal=appointments',
                        dedupeKey: "apt-assignee-{$newStatus}:{$appointment->id}:{$appointment->appointment_date?->format('Y-m-d')}-{$appointment->start_time}",
                    );
                }

                // 2. Notify the requesting parishioner (in-app + genuine email dispatch)
                $notifResult = $notifier->notifyUser(
                    userId: $appointment->user_id,
                    title: "Appointment {$statusLabel}: {$appointment->appointmentType?->name}",
                    message: "Your parish appointment ({$appointment->reference_code}) for {$appointment->appointmentType?->name} has been marked as {$statusLabel}.".($appointment->admin_notes ? "\n\nOffice Note: {$appointment->admin_notes}" : ''),
                    category: 'appointment',
                    type: $newStatus === 'approved' ? 'success' : ($newStatus === 'rejected' ? 'warning' : 'info'),
                    link: '/dashboard?portal=appointments',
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
                    dedupeKey: "apt-status:{$appointment->id}:{$newStatus}:{$appointment->appointment_date?->format('Y-m-d')}-{$appointment->start_time}",
                );
            });
        });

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
            'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer', 'assignedPersonnel', 'assignedStaff'])),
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

        $appointment = Appointment::with('appointmentType')->findOrFail($id);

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

            if ($appointment->assigned_personnel_id) {
                app(ParishNotificationService::class)->notifyUser(
                    userId: $appointment->assigned_personnel_id,
                    title: "Appointment Cancelled: {$appointment->reference_code}",
                    message: "{$appointment->requester_name} cancelled their {$appointment->appointmentType?->name} scheduled for {$appointment->appointment_date?->format('F j, Y')} at {$appointment->start_time}.",
                    category: 'appointment',
                    type: 'warning',
                    link: '/dashboard?portal=appointments',
                    dedupeKey: "apt-cancel-owner:{$appointment->id}:p{$appointment->assigned_personnel_id}",
                );
            }

            ActivityLog::record('CANCEL_APPOINTMENT', 'Parish Appointments', "Parishioner cancelled appointment {$appointment->reference_code}.");

            return response()->json([
                'status' => 'success',
                'message' => "Appointment {$appointment->reference_code} cancelled.",
                'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer', 'assignedPersonnel', 'assignedStaff'])),
            ]);
        }

        $appointment->update([
            'status' => 'pending',
            'suggested_date' => $validated['suggested_date'] ?? null,
            'suggested_time' => $validated['suggested_time'] ?? null,
            'details' => trim($appointment->details."\n[Reschedule Request: ".($validated['suggested_date'] ?? '').' '.($validated['suggested_time'] ?? '').(! empty($validated['notes']) ? " - {$validated['notes']}" : '').']'),
        ]);

        app(ParishNotificationService::class)->notifyRoles(
            roles: ['Super Admin', 'Staff'],
            title: "Reschedule Requested: {$appointment->reference_code}",
            message: "{$appointment->requester_name} requested to reschedule {$appointment->appointmentType?->name} to ".($validated['suggested_date'] ?? 'new date').' '.($validated['suggested_time'] ?? ''),
            category: 'appointment',
            type: 'warning',
            link: '/dashboard?portal=appointments',
            dedupePrefix: "apt-resched-req:{$appointment->id}:".($validated['suggested_date'] ?? 'na'),
            excludeUserId: $user->id,
        );

        ActivityLog::record('RESCHEDULE_REQUEST', 'Parish Appointments', "Parishioner requested reschedule for {$appointment->reference_code}.");

        return response()->json([
            'status' => 'success',
            'message' => 'Reschedule request submitted for parish office approval.',
            'appointment' => $this->formatAppointment($appointment->fresh(['appointmentType', 'parishioner', 'reviewer', 'assignedPersonnel', 'assignedStaff'])),
        ]);
    }

    /**
     * Secure Private Document Download (RA 10173 compliant: only owner, assigned personnel, or authorized staff)
     */
    public function downloadDocument(Request $request, int $id): StreamedResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $appointment = Appointment::findOrFail($id);
        $isOwner = $appointment->user_id === $user->id
            || ($user->parishioner_id && $appointment->parishioner_id === $user->parishioner_id)
            || ($appointment->assigned_personnel_id && (int) $appointment->assigned_personnel_id === (int) $user->id);

        if (! $isOwner && ! $this->canManage($request)) {
            abort(403, 'Unauthorized: Protected parish document.');
        }

        if (! $appointment->document_path || ! Storage::exists($appointment->document_path)) {
            abort(404, 'Supporting document not found.');
        }

        ActivityLog::record('DOWNLOAD_APPOINTMENT_DOCUMENT', 'Parish Appointments', "Accessed supporting document for {$appointment->reference_code}.");

        return Storage::download($appointment->document_path, $appointment->document_name ?: basename($appointment->document_path));
    }

    protected function findPersonnelConflict(int $personnelId, string $date, string $startTime, ?int $excludeAppointmentId = null): ?Appointment
    {
        return Appointment::with('appointmentType')
            ->where('assigned_personnel_id', $personnelId)
            ->when($excludeAppointmentId, fn ($q) => $q->where('id', '!=', $excludeAppointmentId))
            ->whereDate('appointment_date', $date)
            ->where('start_time', $startTime)
            ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
            ->first();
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
            'purpose' => $a->purpose ?: ($a->appointmentType?->name ?? 'Parish Service'),
            'location' => $a->location ?: 'Parish Office',
            'details' => $a->details,
            'has_document' => ! empty($a->document_path),
            'document_name' => $a->document_name,
            'document_download_url' => ! empty($a->document_path) ? url("/api/parish/appointments/{$a->id}/document") : null,
            'status' => $a->status,
            'suggested_date' => $a->suggested_date?->format('Y-m-d'),
            'suggested_time' => $a->suggested_time,
            'admin_notes' => $a->admin_notes,
            'reviewed_by_name' => $a->reviewer?->name,
            'assigned_personnel_id' => $a->assigned_personnel_id,
            'assigned_personnel_name' => $a->assignedPersonnel?->name,
            'assigned_personnel_is_priest' => (bool) ($a->assignedPersonnel?->isParishPriest() ?? false),
            'assigned_staff_name' => $a->assignedStaff?->name,
            'assigned_at' => $a->assigned_at?->format('Y-m-d H:i'),
            'reviewed_at' => $a->reviewed_at?->format('Y-m-d H:i'),
            'created_at' => $a->created_at?->format('Y-m-d H:i'),
        ];
    }
}
