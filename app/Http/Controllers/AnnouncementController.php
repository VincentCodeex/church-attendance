<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Announcement;
use App\Models\AnnouncementRead;
use App\Models\MassCelebration;
use App\Models\ParishEvent;
use App\Models\Parishioner;
use App\Models\ParishSetting;
use App\Models\User;
use App\Services\ParishNotificationService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class AnnouncementController extends Controller
{
    protected function authorizeManage(Request $request): void
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isAdmin() && ! $user->isStaff() && ! $user->can('manage-announcements')) {
            abort(403, 'Unauthorized: Only parish administrators and staff can manage announcements.');
        }
    }

    /**
     * Public Visitor Page: Public Announcements, Mass Schedules, and Parish Events (No login required).
     * Strictly filters is_public = true and exposes ZERO private parishioner PII.
     */
    public function showPublicPage(): InertiaResponse
    {
        $announcements = Announcement::query()
            ->where('is_public', true)
            ->currentlyPublished()
            ->orderByDesc('is_urgent')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->limit(30)
            ->get()
            ->map(fn (Announcement $a) => $this->formatAnnouncement($a, false));

        $upcomingMasses = MassCelebration::query()
            ->where('is_completed', false)
            ->orderBy('date')
            ->orderBy('time')
            ->limit(12)
            ->get()
            ->map(fn (MassCelebration $m) => [
                'id' => $m->id,
                'name' => $m->name,
                'season' => $m->season,
                'date' => $m->date ? $m->date->format('Y-m-d') : '',
                'time' => $m->time,
                'presider' => $m->presider,
                'language' => $m->language,
                'typeBadge' => $m->type_badge,
            ]);

        $upcomingEvents = ParishEvent::query()
            ->where('is_public', true)
            ->whereIn('status', ['upcoming', 'ongoing'])
            ->orderBy('event_date')
            ->orderBy('start_time')
            ->limit(12)
            ->get()
            ->map(fn (ParishEvent $e) => [
                'id' => $e->id,
                'title' => $e->title,
                'category' => $e->category,
                'description' => $e->description,
                'event_date' => $e->event_date?->format('Y-m-d'),
                'start_time' => $e->start_time,
                'end_time' => $e->end_time,
                'location' => $e->location,
                'organizer_name' => $e->organizer_name,
            ]);

        return Inertia::render('parish/public-announcements', [
            'parishName' => ParishSetting::get('parish_name', 'Our Lady of Fatima Parish'),
            'diocese' => ParishSetting::get('diocese', 'Diocese of Digos'),
            'liturgicalSeason' => ParishSetting::get('liturgical_season', 'Ordinary Time'),
            'contactEmail' => ParishSetting::get('contact_email', 'fatimaparish.digos@gmail.com'),
            'contactPhone' => ParishSetting::get('contact_phone', '(082) 553-2419'),
            'announcements' => $announcements,
            'upcomingMasses' => $upcomingMasses,
            'upcomingEvents' => $upcomingEvents,
            'categories' => Announcement::CATEGORIES,
        ]);
    }

    /**
     * Public JSON feed for visitors (no PII)
     */
    public function publicIndex(Request $request): JsonResponse
    {
        $query = Announcement::query()
            ->where('is_public', true)
            ->currentlyPublished()
            ->orderByDesc('is_urgent')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at');

        if ($cat = trim((string) $request->query('category', ''))) {
            if ($cat !== 'All') {
                $query->where('category', $cat);
            }
        }

        return response()->json([
            'status' => 'success',
            'announcements' => $query->limit(50)->get()->map(fn (Announcement $a) => $this->formatAnnouncement($a, false)),
            'categories' => Announcement::CATEGORIES,
        ]);
    }

    /**
     * Authenticated Announcements Feed (Admin sees all statuses; Parishioners see published items targeting them)
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $canManage = $user->isAdmin() || $user->isStaff() || $user->can('manage-announcements');
        $query = Announcement::withCount('reads')
            ->orderByDesc('is_urgent')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at');

        if (! $canManage) {
            $query->currentlyPublished();

            $parishioner = Parishioner::query()
                ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
                ->orWhere('email', strtolower(trim((string) $user->email)))
                ->first();

            $myBarangay = $parishioner?->barangay;
            $myZone = $parishioner?->zone;
            $myMinistries = $parishioner
                ? array_values(array_unique(array_filter(array_merge(
                    [$parishioner->ministry],
                    $parishioner->ministries()->pluck('name')->all()
                ))))
                : [];

            $query->where(function ($q) use ($myBarangay, $myZone, $myMinistries) {
                $q->where('audience_type', 'all')
                    ->orWhereNull('target_audience');
                if ($myBarangay) {
                    $q->orWhere(function ($bq) use ($myBarangay) {
                        $bq->where('audience_type', 'barangay')->where('target_audience', $myBarangay);
                    });
                }
                if ($myZone) {
                    $q->orWhere(function ($zq) use ($myZone) {
                        $zq->where('audience_type', 'zone')->where('target_audience', $myZone);
                    });
                }
                if (! empty($myMinistries)) {
                    $q->orWhere(function ($mq) use ($myMinistries) {
                        $mq->where('audience_type', 'ministry')->whereIn('target_audience', $myMinistries);
                    });
                }
            });
        } elseif ($status = trim((string) $request->query('status', ''))) {
            if ($status !== 'All') {
                $query->where('status', $status);
            }
        }

        if ($cat = trim((string) $request->query('category', ''))) {
            if ($cat !== 'All') {
                $query->where('category', $cat);
            }
        }

        $readIds = AnnouncementRead::where('user_id', $user->id)->pluck('announcement_id')->flip()->all();

        $items = $query->get()->map(fn (Announcement $a) => $this->formatAnnouncement($a, isset($readIds[$a->id])));

        return response()->json([
            'status' => 'success',
            'announcements' => $items,
            'unread_count' => $items->where('is_read', false)->count(),
            'categories' => Announcement::CATEGORIES,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $request->merge([
            'title' => trim((string) $request->input('title', '')),
            'content' => trim((string) $request->input('content', '')),
        ]);

        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'category' => 'required|string|in:'.implode(',', Announcement::CATEGORIES),
            'content' => 'required|string|min:5',
            'status' => 'nullable|string|in:draft,scheduled,published,archived',
            'is_urgent' => 'nullable|boolean',
            'is_public' => 'nullable|boolean',
            'audience_type' => 'nullable|string|in:all,barangay,ministry,zone',
            'target_audience' => 'nullable|string|max:150',
            'published_at' => 'nullable|date',
            'expires_at' => 'nullable|date|after_or_equal:published_at',
            'send_email_alert' => 'nullable|boolean',
            'image' => 'nullable|image|max:5120',
            'attachment' => 'nullable|file|mimes:pdf,doc,docx|max:10240',
        ], [
            'title.required' => 'Announcement title is required.',
            'content.required' => 'Announcement details are required.',
            'expires_at.after_or_equal' => 'Expiration date must be on or after the publication date.',
        ]);

        $imagePath = null;
        if ($request->hasFile('image')) {
            $imagePath = $request->file('image')->store('announcements/images', 'public');
        }

        $attachmentPath = null;
        $attachmentName = null;
        if ($request->hasFile('attachment')) {
            $attachmentName = $request->file('attachment')->getClientOriginalName();
            $attachmentPath = $request->file('attachment')->store('announcements/docs', 'public');
        }

        $status = $validated['status'] ?? 'published';
        $publishedAt = ! empty($validated['published_at'])
            ? Carbon::parse($validated['published_at'])
            : ($status === 'published' ? Carbon::now('Asia/Manila') : null);

        $announcement = Announcement::create([
            'title' => trim($validated['title']),
            'category' => $validated['category'],
            'content' => $validated['content'],
            'excerpt' => Str::limit(strip_tags($validated['content']), 220),
            'image_path' => $imagePath,
            'attachment_path' => $attachmentPath,
            'attachment_name' => $attachmentName,
            'status' => $status,
            'is_urgent' => (bool) ($validated['is_urgent'] ?? false),
            'is_public' => array_key_exists('is_public', $validated) ? (bool) $validated['is_public'] : true,
            'audience_type' => $validated['audience_type'] ?? 'all',
            'target_audience' => ($validated['audience_type'] ?? 'all') === 'all' ? null : ($validated['target_audience'] ?? null),
            'published_at' => $publishedAt,
            'expires_at' => ! empty($validated['expires_at']) ? Carbon::parse($validated['expires_at']) : null,
            'author_id' => $request->user()->id,
            'author_name' => $request->user()->name,
        ]);

        // Broadcast in-app notification when published
        if ($status === 'published') {
            $this->broadcastAnnouncementNotification($announcement, (bool) ($validated['send_email_alert'] ?? false));
        }

        ActivityLog::record(
            'CREATE_ANNOUNCEMENT',
            'Announcement Center',
            "Created announcement '{$announcement->title}' [{$announcement->category}] (Status: {$announcement->status})."
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Announcement saved successfully.',
            'announcement' => $this->formatAnnouncement($announcement->loadCount('reads'), true),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $announcement = Announcement::findOrFail($id);

        $validated = $request->validate([
            'title' => 'sometimes|required|string|min:3|max:255',
            'category' => 'sometimes|required|string|max:80',
            'content' => 'sometimes|required|string|min:5',
            'status' => 'nullable|string|in:draft,scheduled,published,archived',
            'is_urgent' => 'nullable|boolean',
            'is_public' => 'nullable|boolean',
            'audience_type' => 'nullable|string|in:all,barangay,ministry,zone',
            'target_audience' => 'nullable|string|max:150',
            'published_at' => 'nullable|date',
            'expires_at' => 'nullable|date',
            'image' => 'nullable|image|max:5120',
            'attachment' => 'nullable|file|mimes:pdf,doc,docx|max:10240',
        ]);

        if ($request->hasFile('image')) {
            if ($announcement->image_path) {
                Storage::disk('public')->delete($announcement->image_path);
            }
            $announcement->image_path = $request->file('image')->store('announcements/images', 'public');
        }

        if ($request->hasFile('attachment')) {
            if ($announcement->attachment_path) {
                Storage::disk('public')->delete($announcement->attachment_path);
            }
            $announcement->attachment_name = $request->file('attachment')->getClientOriginalName();
            $announcement->attachment_path = $request->file('attachment')->store('announcements/docs', 'public');
        }

        $wasPublished = $announcement->status === 'published';
        $newStatus = $validated['status'] ?? $announcement->status;

        $announcement->fill([
            'title' => isset($validated['title']) ? trim($validated['title']) : $announcement->title,
            'category' => $validated['category'] ?? $announcement->category,
            'content' => $validated['content'] ?? $announcement->content,
            'excerpt' => isset($validated['content']) ? Str::limit(strip_tags($validated['content']), 220) : $announcement->excerpt,
            'status' => $newStatus,
            'is_urgent' => array_key_exists('is_urgent', $validated) ? (bool) $validated['is_urgent'] : $announcement->is_urgent,
            'is_public' => array_key_exists('is_public', $validated) ? (bool) $validated['is_public'] : $announcement->is_public,
            'audience_type' => $validated['audience_type'] ?? $announcement->audience_type,
            'target_audience' => array_key_exists('target_audience', $validated)
                ? (($validated['audience_type'] ?? $announcement->audience_type) === 'all' ? null : $validated['target_audience'])
                : $announcement->target_audience,
            'published_at' => array_key_exists('published_at', $validated)
                ? ($validated['published_at'] ? Carbon::parse($validated['published_at']) : null)
                : ($newStatus === 'published' && ! $announcement->published_at ? Carbon::now('Asia/Manila') : $announcement->published_at),
            'expires_at' => array_key_exists('expires_at', $validated)
                ? ($validated['expires_at'] ? Carbon::parse($validated['expires_at']) : null)
                : $announcement->expires_at,
        ]);
        $announcement->save();

        if (! $wasPublished && $newStatus === 'published') {
            $this->broadcastAnnouncementNotification($announcement, false);
        }

        ActivityLog::record('UPDATE_ANNOUNCEMENT', 'Announcement Center', "Updated announcement '{$announcement->title}' (Status: {$announcement->status}).");

        return response()->json([
            'status' => 'success',
            'message' => 'Announcement updated.',
            'announcement' => $this->formatAnnouncement($announcement->loadCount('reads'), true),
        ]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $announcement = Announcement::findOrFail($id);
        AnnouncementRead::updateOrCreate(
            ['announcement_id' => $announcement->id, 'user_id' => $user->id],
            ['read_at' => now()]
        );

        return response()->json([
            'status' => 'success',
            'announcement_id' => $announcement->id,
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $announcement = Announcement::findOrFail($id);
        $title = $announcement->title;

        if ($announcement->image_path) {
            Storage::disk('public')->delete($announcement->image_path);
        }
        if ($announcement->attachment_path) {
            Storage::disk('public')->delete($announcement->attachment_path);
        }

        $announcement->delete();

        ActivityLog::record('DELETE_ANNOUNCEMENT', 'Announcement Center', "Deleted announcement '{$title}'.");

        return response()->json(['status' => 'success', 'message' => 'Announcement deleted.']);
    }

    protected function broadcastAnnouncementNotification(Announcement $announcement, bool $sendEmail): void
    {
        $notifier = app(ParishNotificationService::class);
        $category = $announcement->is_urgent ? 'urgent' : 'announcement';
        $type = $announcement->is_urgent ? 'warning' : 'info';

        // Global in-app announcement notification
        $notifier->notifyUser(
            userId: null,
            title: ($announcement->is_urgent ? '[URGENT] ' : '').$announcement->title,
            message: Str::limit(strip_tags($announcement->content), 180),
            category: $category,
            type: $type,
            link: '/dashboard',
            sendEmail: false,
        );

        if ($sendEmail) {
            $users = User::where('status', 'active')->whereNotNull('email')->limit(50)->get();
            foreach ($users as $u) {
                $notifier->notifyUser(
                    userId: $u->id,
                    title: $announcement->title,
                    message: $announcement->content,
                    category: $category,
                    type: $type,
                    link: '/announcements',
                    sendEmail: true,
                    recipientEmail: $u->email,
                    recipientName: $u->name,
                    emailDetails: [
                        'Category' => $announcement->category,
                        'Published By' => $announcement->author_name ?? 'Parish Office',
                    ],
                );
            }
        }
    }

    protected function formatAnnouncement(Announcement $a, bool $isRead): array
    {
        return [
            'id' => $a->id,
            'title' => $a->title,
            'category' => $a->category,
            'content' => $a->content,
            'excerpt' => $a->excerpt ?? Str::limit(strip_tags($a->content), 220),
            'image_url' => $a->image_path ? asset('storage/'.$a->image_path) : null,
            'attachment_url' => $a->attachment_path ? asset('storage/'.$a->attachment_path) : null,
            'attachment_name' => $a->attachment_name,
            'status' => $a->status,
            'is_urgent' => (bool) $a->is_urgent,
            'is_public' => (bool) $a->is_public,
            'audience_type' => $a->audience_type,
            'target_audience' => $a->target_audience,
            'published_at' => $a->published_at?->format('Y-m-d H:i'),
            'expires_at' => $a->expires_at?->format('Y-m-d H:i'),
            'author_name' => $a->author_name ?? 'Parish Office',
            'reads_count' => (int) ($a->reads_count ?? 0),
            'is_read' => $isRead,
            'created_at' => $a->created_at?->format('Y-m-d H:i'),
        ];
    }
}
