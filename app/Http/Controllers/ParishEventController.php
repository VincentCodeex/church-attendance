<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\EventRegistration;
use App\Models\MassCelebration;
use App\Models\ParishEvent;
use App\Models\Parishioner;
use App\Services\ParishNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ParishEventController extends Controller
{
    protected function canManage(Request $request): bool
    {
        $user = $request->user();

        return $user && ($user->isAdmin() || $user->isStaff() || $user->can('manage-events'));
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $isManager = $this->canManage($request);
        $query = ParishEvent::with('registrations')
            ->orderBy('event_date')
            ->orderBy('start_time');

        if (! $isManager) {
            $query->where('status', '!=', 'cancelled');
        }

        $events = $query->get()->map(fn (ParishEvent $e) => $this->formatEvent($e, $user->id, $isManager));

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

        return response()->json([
            'status' => 'success',
            'events' => $events,
            'masses' => $masses,
            'categories' => ParishEvent::CATEGORIES,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized: Only parish administrators and staff can create events.');
        }

        $categoryAliases = [
            'Sunday Mass Celebrations' => 'Sunday Mass Celebration',
            'Christmas Activities' => 'Christmas Activity',
            'Holy Week Celebrations' => 'Holy Week Celebration',
            'Youth Gatherings' => 'Youth Gathering',
            'Religious Seminars' => 'Religious Seminar',
            'Recollections' => 'Recollection',
            'Parish Meetings' => 'Parish Meeting',
            'Ministry Activities' => 'Ministry Activity',
        ];
        $rawCategory = trim((string) $request->input('category', ''));

        $request->merge([
            'title' => trim((string) $request->input('title', '')),
            'category' => $categoryAliases[$rawCategory] ?? $rawCategory,
            'location' => $request->filled('location') ? trim((string) $request->input('location')) : null,
            'organizer_name' => $request->filled('organizer_name') ? trim((string) $request->input('organizer_name')) : null,
        ]);

        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'category' => 'required|string|in:'.implode(',', ParishEvent::CATEGORIES),
            'description' => 'nullable|string|max:3000',
            'event_date' => 'required|date_format:Y-m-d',
            'start_time' => ['required', 'string', 'max:20', 'regex:/^(\d{1,2}:\d{2}(\s?(AM|PM))?)$/i'],
            'end_time' => ['nullable', 'string', 'max:20', 'regex:/^(\d{1,2}:\d{2}(\s?(AM|PM))?)$/i'],
            'location' => 'nullable|string|max:255',
            'organizer_name' => 'nullable|string|max:150',
            'participating_ministries' => 'nullable|array',
            'participating_ministries.*' => 'string|max:100',
            'allow_registration' => 'nullable|boolean',
            'max_participants' => 'nullable|integer|min:1|max:5000',
            'is_public' => 'nullable|boolean',
            'status' => 'nullable|string|in:upcoming,ongoing,completed,cancelled',
        ], [
            'start_time.regex' => 'Start time must follow a valid format (e.g., 08:00 AM or 08:00).',
            'end_time.regex' => 'End time must follow a valid format (e.g., 04:00 PM or 16:00).',
            'max_participants.min' => 'Maximum participants must be at least 1.',
        ]);

        $event = ParishEvent::create([
            'title' => trim($validated['title']),
            'category' => $validated['category'],
            'description' => $validated['description'] ?? null,
            'event_date' => $validated['event_date'],
            'start_time' => $validated['start_time'],
            'end_time' => $validated['end_time'] ?? null,
            'location' => $validated['location'] ?? 'Our Lady of Fatima Parish Church',
            'organizer_name' => $validated['organizer_name'] ?? $request->user()->name,
            'participating_ministries' => $validated['participating_ministries'] ?? [],
            'allow_registration' => array_key_exists('allow_registration', $validated) ? (bool) $validated['allow_registration'] : true,
            'max_participants' => $validated['max_participants'] ?? null,
            'is_public' => array_key_exists('is_public', $validated) ? (bool) $validated['is_public'] : true,
            'status' => $validated['status'] ?? 'upcoming',
            'created_by' => $request->user()->id,
        ]);

        app(ParishNotificationService::class)->notifyUser(
            userId: null,
            title: "New Parish Event: {$event->title}",
            message: "{$event->category} scheduled on {$event->event_date?->format('F j, Y')} at {$event->start_time} ({$event->location}).",
            category: 'event',
            type: 'info',
            link: '/announcements',
            sendEmail: false,
        );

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

        $event = ParishEvent::findOrFail($id);

        $validated = $request->validate([
            'title' => 'sometimes|required|string|min:3|max:255',
            'category' => 'sometimes|required|string|max:80',
            'description' => 'nullable|string|max:3000',
            'event_date' => 'sometimes|required|date_format:Y-m-d',
            'start_time' => 'sometimes|required|string|max:20',
            'end_time' => 'nullable|string|max:20',
            'location' => 'nullable|string|max:255',
            'organizer_name' => 'nullable|string|max:150',
            'participating_ministries' => 'nullable|array',
            'allow_registration' => 'nullable|boolean',
            'max_participants' => 'nullable|integer|min:1|max:5000',
            'is_public' => 'nullable|boolean',
            'status' => 'nullable|string|in:upcoming,ongoing,completed,cancelled',
        ]);

        $event->update($validated);

        ActivityLog::record('UPDATE_EVENT', 'Parish Events', "Updated parish event '{$event->title}'.");

        return response()->json([
            'status' => 'success',
            'message' => 'Event updated.',
            'event' => $this->formatEvent($event->load('registrations'), $request->user()->id, true),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        if (! $this->canManage($request)) {
            abort(403, 'Unauthorized');
        }

        $event = ParishEvent::findOrFail($id);
        $title = $event->title;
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

        $parishioner = Parishioner::query()
            ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
            ->orWhere('email', strtolower(trim((string) $user->email)))
            ->first();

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
