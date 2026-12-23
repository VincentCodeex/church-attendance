<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Appointment;
use App\Models\EventRegistration;
use App\Models\MassCelebration;
use App\Models\Ministry;
use App\Models\ParishEvent;
use App\Models\Parishioner;
use App\Models\User;
use App\Services\ParishNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ParishEventController extends Controller
{
    protected function canManage(Request $request): bool
    {
        $user = $request->user();

        return $user && ($user->isSuperAdmin() || $user->can('manage-events'));
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isSuperAdmin() && ! $user->can('view-events') && ! $user->can('manage-events')) {
            abort(403, 'Unauthorized: Permission to view events is required.');
        }

        $isManager = $this->canManage($request);
        $query = ParishEvent::with('registrations')
            ->orderBy('event_date')
            ->orderBy('start_time');

        if (! $isManager) {
            $query->where('status', '!=', 'cancelled');
        }

        $candidateEvents = $query->get();

        // Filter events by target audience for non-managers (e.g. ministry-only events stay scoped to that ministry)
        if (! $isManager) {
            $parishioner = $this->resolveUserParishioner($user);
            $myMinistries = $this->resolveUserMinistries($parishioner);
            $candidateEvents = $candidateEvents
                ->filter(fn (ParishEvent $e) => $this->eventMatchesUser($e, $user, $parishioner, $myMinistries))
                ->values();
        }

        $events = $candidateEvents->map(fn (ParishEvent $e) => $this->formatEvent($e, $user->id, $isManager));

        $masses = MassCelebration::orderBy('date')->orderBy('time')->get()->map(fn (MassCelebration $m) => [
            'id' => $m->id,
            'title' => $m->name,
            'date' => $m->date?->format('Y-m-d'),
            'time' => $m->time,
            'presider' => $m->presider,
            'season' => $m->season,
            'type_badge' => $m->type_badge,
            'is_completed' => (bool) $m->is_completed,
        ]);

        // Unified Parish Calendar: include scheduled appointments authorized for this user
        $apptQuery = Appointment::with(['appointmentType', 'assignedPersonnel'])
            ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
            ->orderBy('appointment_date')
            ->orderBy('start_time');

        if ($user->isSuperAdmin() || $user->can('manage-appointments') || $user->can('approve-appointments')) {
            // Staff / Parish Priest see assigned & office scheduled appointments
        } else {
            // Parishioner / Servant strictly see ONLY their own appointments on the calendar
            $apptQuery->where(function ($q) use ($user) {
                $q->where('user_id', $user->id);
                if ($user->parishioner_id) {
                    $q->orWhere('parishioner_id', $user->parishioner_id);
                }
            });
        }

        $calendarAppointments = $apptQuery->get()->map(fn (Appointment $a) => [
            'id' => $a->id,
            'reference_code' => $a->reference_code,
            'title' => $a->appointmentType?->name ?? 'Appointment',
            'date' => $a->appointment_date?->format('Y-m-d'),
            'time' => $a->start_time,
            'status' => $a->status,
            'requester_name' => $a->requester_name,
            'assigned_personnel_name' => $a->assignedPersonnel?->name,
            'is_assigned_to_me' => $a->assigned_personnel_id && (int) $a->assigned_personnel_id === (int) $user->id,
        ])->values()->all();

        $ministries = Ministry::where('is_active', true)->orderBy('name')->pluck('name')->values()->all();

        return response()->json([
            'status' => 'success',
            'events' => $events,
            'masses' => $masses,
            'appointments' => $calendarAppointments,
            'categories' => ParishEvent::CATEGORIES,
            'ministries' => $ministries,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized: Only parish administrators and staff can create events.');
        }

        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'category' => 'required|string|max:80',
            'description' => 'nullable|string|max:3000',
            'event_date' => 'required|date_format:Y-m-d',
            'start_time' => 'required|string|max:20',
            'end_time' => 'nullable|string|max:20',
            'location' => 'nullable|string|max:255',
            'organizer_name' => 'nullable|string|max:150',
            'participating_ministries' => 'nullable',
            'audience_type' => 'nullable|string|in:all,parishioners,staff,servants,ministry',
            'target_audience' => 'nullable|string|max:150',
            'allow_registration' => 'nullable|boolean',
            'max_participants' => 'nullable|integer|min:1|max:5000',
            'is_public' => 'nullable|boolean',
            'status' => 'nullable|string|in:upcoming,ongoing,completed,cancelled',
            'force_override' => 'nullable|boolean',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp,gif|max:5120',
        ]);

        $location = trim((string) ($validated['location'] ?? '')) ?: 'Our Lady of Fatima Parish Church';
        $forceOverride = (bool) ($validated['force_override'] ?? false);

        // Schedule Conflict Detection (same date, start_time, and location)
        if (! $forceOverride) {
            $conflict = ParishEvent::whereDate('event_date', $validated['event_date'])
                ->where('start_time', $validated['start_time'])
                ->where('location', $location)
                ->whereIn('status', ['upcoming', 'ongoing'])
                ->first();

            if ($conflict) {
                return response()->json([
                    'status' => 'error',
                    'conflict' => true,
                    'message' => "Schedule conflict: '{$conflict->title}' is already scheduled at {$location} on {$validated['event_date']} at {$validated['start_time']}.",
                ], 409);
            }
        }

        $ministries = $this->normalizeArray($request->input('participating_ministries'));
        $audienceType = $validated['audience_type'] ?? 'all';
        $targetAudience = $audienceType === 'ministry'
            ? (trim((string) ($validated['target_audience'] ?? '')) ?: ($ministries[0] ?? null))
            : null;

        $imagePath = null;
        if ($request->hasFile('image')) {
            $imagePath = $request->file('image')->store('events/images', 'public');
        }

        $event = DB::transaction(function () use ($validated, $location, $ministries, $audienceType, $targetAudience, $imagePath, $request) {
            $record = ParishEvent::create([
                'title' => trim($validated['title']),
                'category' => $validated['category'],
                'description' => $validated['description'] ?? null,
                'event_date' => $validated['event_date'],
                'start_time' => $validated['start_time'],
                'end_time' => $validated['end_time'] ?? null,
                'location' => $location,
                'organizer_name' => $validated['organizer_name'] ?? $request->user()->name,
                'participating_ministries' => $ministries,
                'audience_type' => $audienceType,
                'target_audience' => $targetAudience,
                'image_path' => $imagePath,
                'allow_registration' => array_key_exists('allow_registration', $validated) ? (bool) $validated['allow_registration'] : true,
                'max_participants' => $validated['max_participants'] ?? null,
                'is_public' => $audienceType === 'all'
                    ? (array_key_exists('is_public', $validated) ? (bool) $validated['is_public'] : true)
                    : false,
                'status' => $validated['status'] ?? 'upcoming',
                'created_by' => $request->user()->id,
            ]);

            DB::afterCommit(function () use ($record) {
                $recipients = $this->resolveTargetUsers($record);
                if ($recipients->isNotEmpty()) {
                    app(ParishNotificationService::class)->notifyUsers(
                        users: $recipients,
                        title: "New Parish Event: {$record->title}",
                        message: "{$record->category} scheduled on {$record->event_date?->format('F j, Y')} at {$record->start_time} ({$record->location}).",
                        category: 'event',
                        type: 'info',
                        link: '/dashboard?portal=events',
                        dedupePrefix: "event-new:{$record->id}",
                    );
                }
            });

            return $record;
        });

        ActivityLog::record('CREATE_EVENT', 'Parish Events', "Scheduled parish event '{$event->title}' on {$event->event_date?->format('Y-m-d')}.");

        return response()->json([
            'status' => 'success',
            'message' => "Event '{$event->title}' scheduled successfully.",
            'event' => $this->formatEvent($event->load('registrations'), $request->user()->id, true),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized');
        }

        $event = ParishEvent::with('registrations')->findOrFail($id);

        $validated = $request->validate([
            'title' => 'sometimes|required|string|min:3|max:255',
            'category' => 'sometimes|required|string|max:80',
            'description' => 'nullable|string|max:3000',
            'event_date' => 'sometimes|required|date_format:Y-m-d',
            'start_time' => 'sometimes|required|string|max:20',
            'end_time' => 'nullable|string|max:20',
            'location' => 'nullable|string|max:255',
            'organizer_name' => 'nullable|string|max:150',
            'participating_ministries' => 'nullable',
            'audience_type' => 'nullable|string|in:all,parishioners,staff,servants,ministry',
            'target_audience' => 'nullable|string|max:150',
            'allow_registration' => 'nullable|boolean',
            'max_participants' => 'nullable|integer|min:1|max:5000',
            'is_public' => 'nullable|boolean',
            'status' => 'nullable|string|in:upcoming,ongoing,completed,cancelled',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp,gif|max:5120',
        ]);

        if ($request->hasFile('image')) {
            if ($event->image_path) {
                Storage::disk('public')->delete($event->image_path);
            }
            $event->image_path = $request->file('image')->store('events/images', 'public');
        }

        $oldDate = $event->event_date?->format('Y-m-d');
        $oldTime = $event->start_time;
        $oldLocation = $event->location;
        $oldStatus = $event->status;

        $updatePayload = collect($validated)->except(['image', 'participating_ministries'])->all();
        if ($request->has('participating_ministries')) {
            $updatePayload['participating_ministries'] = $this->normalizeArray($request->input('participating_ministries'));
        }

        $event->fill($updatePayload);
        $event->save();

        $scheduleChanged = $oldDate !== $event->event_date?->format('Y-m-d')
            || $oldTime !== $event->start_time
            || $oldLocation !== $event->location
            || $oldStatus !== $event->status;

        if ($scheduleChanged) {
            $registeredUserIds = $event->registrations->where('status', '!=', 'cancelled')->pluck('user_id')->filter()->all();
            $targetUsers = $this->resolveTargetUsers($event);
            $registeredUsers = ! empty($registeredUserIds) ? User::whereIn('id', $registeredUserIds)->get() : collect();
            $notifySet = $targetUsers->merge($registeredUsers)->unique('id')->values();

            if ($notifySet->isNotEmpty()) {
                $hash = md5("{$event->event_date?->format('Y-m-d')}|{$event->start_time}|{$event->location}|{$event->status}");
                app(ParishNotificationService::class)->notifyUsers(
                    users: $notifySet,
                    title: "Event Schedule Updated: {$event->title}",
                    message: "Updated to {$event->event_date?->format('F j, Y')} at {$event->start_time} ({$event->location}) — Status: ".ucfirst($event->status).'.',
                    category: 'event',
                    type: $event->status === 'cancelled' ? 'warning' : 'info',
                    link: '/dashboard?portal=events',
                    dedupePrefix: "event-upd:{$event->id}:{$hash}",
                );
            }
        }

        ActivityLog::record('UPDATE_EVENT', 'Parish Events', "Updated parish event '{$event->title}'.");

        return response()->json([
            'status' => 'success',
            'message' => 'Event updated.',
            'event' => $this->formatEvent($event->fresh('registrations'), $request->user()->id, true),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized');
        }

        $event = ParishEvent::findOrFail($id);
        $title = $event->title;
        if ($event->image_path) {
            Storage::disk('public')->delete($event->image_path);
        }
        $event->delete();

        ActivityLog::record('DELETE_EVENT', 'Parish Events', "Deleted parish event '{$title}'.");

        return response()->json(['status' => 'success', 'message' => 'Event deleted.']);
    }

    public function register(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $event = ParishEvent::with('registrations')->findOrFail($id);

        if (! $event->allow_registration || $event->status === 'cancelled' || $event->status === 'completed') {
            return response()->json([
                'status' => 'error',
                'message' => 'Registration is not open for this event.',
            ], 422);
        }

        $activeCount = $event->registrations->where('status', '!=', 'cancelled')->count();
        if ($event->max_participants && $activeCount >= $event->max_participants) {
            return response()->json([
                'status' => 'error',
                'message' => 'This event has reached its maximum participant capacity.',
            ], 422);
        }

        $parishioner = $this->resolveUserParishioner($user);

        $existing = EventRegistration::where('parish_event_id', $event->id)
            ->where('user_id', $user->id)
            ->first();

        if ($existing) {
            $existing->update(['status' => 'registered']);
        } else {
            EventRegistration::create([
                'parish_event_id' => $event->id,
                'parishioner_id' => $parishioner?->id,
                'user_id' => $user->id,
                'participant_name' => $parishioner?->name ?? $user->name,
                'participant_email' => $parishioner?->email ?? $user->email,
                'participant_phone' => $parishioner?->phone,
                'status' => 'registered',
                'notes' => $request->input('notes'),
            ]);
        }

        ActivityLog::record('REGISTER_EVENT', 'Parish Events', "{$user->name} registered for '{$event->title}'.");

        return response()->json([
            'status' => 'success',
            'message' => "You are registered for '{$event->title}'!",
            'event' => $this->formatEvent($event->fresh('registrations'), $user->id, $this->canManage($request)),
        ]);
    }

    public function cancelRegistration(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $event = ParishEvent::findOrFail($id);
        EventRegistration::where('parish_event_id', $event->id)
            ->where('user_id', $user->id)
            ->update(['status' => 'cancelled']);

        return response()->json([
            'status' => 'success',
            'message' => 'Your event registration has been cancelled.',
            'event' => $this->formatEvent($event->fresh('registrations'), $user->id, $this->canManage($request)),
        ]);
    }

    protected function resolveTargetUsers(ParishEvent $event): Collection
    {
        $activeUsers = User::where('status', 'active')->get();
        if (($event->audience_type ?? 'all') === 'all') {
            return $activeUsers;
        }

        $parishionersById = Parishioner::with('ministries')->get()->keyBy('id');
        $parishionersByEmail = $parishionersById->keyBy(fn (Parishioner $p) => strtolower(trim((string) $p->email)));

        return $activeUsers->filter(function (User $u) use ($event, $parishionersById, $parishionersByEmail) {
            $parishioner = ($u->parishioner_id ? $parishionersById->get($u->parishioner_id) : null)
                ?? $parishionersByEmail->get(strtolower(trim((string) $u->email)));
            $myMinistries = $this->resolveUserMinistries($parishioner);

            return $this->eventMatchesUser($event, $u, $parishioner, $myMinistries);
        })->values();
    }

    protected function eventMatchesUser(ParishEvent $e, User $user, ?Parishioner $parishioner, array $myMinistries): bool
    {
        $audience = $e->audience_type ?? 'all';
        if ($audience === 'all') {
            return true;
        }

        return match ($audience) {
            'parishioners' => $user->isParishioner() || $parishioner !== null,
            'staff' => $user->isStaff(),
            'servants' => $user->isServant() || ! empty($myMinistries),
            'ministry' => ! empty($myMinistries) && collect($myMinistries)->contains(function (string $mine) use ($e) {
                $targets = array_values(array_filter(array_merge(
                    $e->target_audience ? [$e->target_audience] : [],
                    is_array($e->participating_ministries) ? $e->participating_ministries : []
                )));
                $mLower = strtolower(trim($mine));
                foreach ($targets as $t) {
                    $tLower = strtolower(trim((string) $t));
                    if ($mLower === $tLower || str_contains($mLower, $tLower) || str_contains($tLower, $mLower)) {
                        return true;
                    }
                }

                return false;
            }),
            default => true,
        };
    }

    protected function resolveUserParishioner(User $user): ?Parishioner
    {
        return Parishioner::with('ministries')
            ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
            ->orWhere('email', strtolower(trim((string) $user->email)))
            ->first();
    }

    protected function resolveUserMinistries(?Parishioner $parishioner): array
    {
        if (! $parishioner) {
            return [];
        }
        $list = [];
        if (! empty($parishioner->ministry) && strtolower($parishioner->ministry) !== 'none') {
            $list[] = $parishioner->ministry;
        }
        foreach ($parishioner->ministries as $m) {
            $list[] = $m->name;
        }

        return array_values(array_unique(array_filter($list)));
    }

    protected function normalizeArray(mixed $raw): array
    {
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);

            return is_array($decoded) ? array_values(array_filter(array_map('trim', $decoded))) : [];
        }

        return is_array($raw) ? array_values(array_filter(array_map('trim', $raw))) : [];
    }

    protected function formatEvent(ParishEvent $e, int $userId, bool $includeParticipants): array
    {
        $activeRegs = $e->registrations->where('status', '!=', 'cancelled');
        $isRegistered = $activeRegs->contains('user_id', $userId);

        return [
            'id' => $e->id,
            'title' => $e->title,
            'category' => $e->category,
            'description' => $e->description ?? '',
            'event_date' => $e->event_date?->format('Y-m-d'),
            'start_time' => $e->start_time,
            'end_time' => $e->end_time,
            'location' => $e->location,
            'organizer_name' => $e->organizer_name ?? 'Parish Office',
            'participating_ministries' => $e->participating_ministries ?? [],
            'audience_type' => $e->audience_type ?? 'all',
            'target_audience' => $e->target_audience,
            'image_url' => $e->image_path ? asset('storage/'.$e->image_path) : null,
            'allow_registration' => (bool) $e->allow_registration,
            'max_participants' => $e->max_participants,
            'is_public' => (bool) $e->is_public,
            'status' => $e->status,
            'participants_count' => $activeRegs->count(),
            'is_registered' => $isRegistered,
            'participants' => $includeParticipants
                ? $activeRegs->map(fn (EventRegistration $r) => [
                    'id' => $r->id,
                    'name' => $r->participant_name,
                    'email' => $r->participant_email,
                    'phone' => $r->participant_phone,
                    'status' => $r->status,
                    'registered_at' => $r->created_at?->format('Y-m-d H:i'),
                ])->values()->all()
                : [],
        ];
    }
}
