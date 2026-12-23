<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Announcement;
use App\Models\AnnouncementRead;
use App\Models\MassCelebration;
use App\Models\Ministry;
use App\Models\ParishEvent;
use App\Models\Parishioner;
use App\Models\ParishSetting;
use App\Models\User;
use App\Services\ParishNotificationService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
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
        if (! $user->isSuperAdmin() && ! $user->can('manage-announcements')) {
            abort(403, 'Unauthorized: Permission to manage announcements is required.');
        }
    }

    protected function canPublishPublicBulletin(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        return $user->isSuperAdmin() || $user->can('publish-public-bulletins');
    }

    /**
     * Public Visitor Page: Public Bulletins, Mass Schedules, and Public Parish Events (No login required).
     * Strictly filters is_public = true AND publication_type = public_bulletin, exposing ZERO private PII.
     */
    public function showPublicPage(): InertiaResponse
    {
        $announcements = Announcement::query()
            ->where('is_public', true)
            ->where('publication_type', 'public_bulletin')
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
     * Public JSON feed for visitors (strictly public bulletins, no PII)
     */
    public function publicIndex(Request $request): JsonResponse
    {
        $query = Announcement::query()
            ->where('is_public', true)
            ->where('publication_type', 'public_bulletin')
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
     * Authenticated Announcements Feed
     * - Managers see all statuses for administration
     * - Non-managers strictly see currently published, non-expired announcements targeting them
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isSuperAdmin() && ! $user->can('view-announcements') && ! $user->can('manage-announcements')) {
            abort(403, 'Unauthorized: Permission to view announcements is required.');
        }

        $canManage = $user->isSuperAdmin() || $user->can('manage-announcements');
        $query = Announcement::withCount('reads')
            ->orderByDesc('is_urgent')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at');

        if (! $canManage) {
            $query->currentlyPublished();
        } else {
            if ($status = trim((string) $request->query('status', ''))) {
                if ($status !== 'All') {
                    $query->where('status', $status);
                }
            }
            if ($pubType = trim((string) $request->query('publication_type', ''))) {
                if ($pubType !== 'All') {
                    $query->where('publication_type', $pubType);
                }
            }
        }

        if ($cat = trim((string) $request->query('category', ''))) {
            if ($cat !== 'All') {
                $query->where('category', $cat);
            }
        }

        $allCandidates = $query->get();

        // Strictly enforce audience visibility for non-managers
        if (! $canManage) {
            $parishioner = $this->resolveUserParishioner($user);
            $myMinistries = $this->resolveUserMinistries($parishioner);

            $allCandidates = $allCandidates
                ->filter(fn (Announcement $a) => $this->announcementMatchesUser($a, $user, $parishioner, $myMinistries))
                ->values();
        }

        $readIds = AnnouncementRead::where('user_id', $user->id)->pluck('announcement_id')->flip()->all();
        $items = $allCandidates->map(fn (Announcement $a) => $this->formatAnnouncement($a, isset($readIds[$a->id])));

        $ministries = Ministry::where('is_active', true)->orderBy('name')->pluck('name')->values()->all();

        return response()->json([
            'status' => 'success',
            'announcements' => $items,
            'unread_count' => $items->where('is_read', false)->count(),
            'categories' => Announcement::CATEGORIES,
            'ministries' => $ministries,
            'can_publish_public_bulletin' => $this->canPublishPublicBulletin($user),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeManage($request);
        $user = $request->user();

        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'category' => 'required|string|max:80',
            'content' => 'required|string|min:5',
            'status' => 'nullable|string|in:draft,scheduled,published,archived',
            'publication_type' => 'nullable|string|in:public_bulletin,targeted',
            'is_urgent' => 'nullable|boolean',
            'is_public' => 'nullable|boolean',
            'audience_type' => 'nullable|string|in:all,everyone,parishioners,staff,servants,ministry,barangay,zone,users',
            'target_audience' => 'nullable|string|max:255',
            'target_audiences' => 'nullable',
            'published_at' => 'nullable|date',
            'expires_at' => 'nullable|date',
            'send_email_alert' => 'nullable|boolean',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp,gif|max:5120',
            'attachment' => 'nullable|file|mimes:pdf,doc,docx|max:10240',
        ]);

        // Determine publication_type (Public Bulletin vs Targeted Announcement)
        $requestedPubType = $validated['publication_type'] ?? null;
        if ($requestedPubType === null) {
            $requestedPubType = array_key_exists('is_public', $validated) && (bool) $validated['is_public']
                ? 'public_bulletin'
                : 'targeted';
        }

        // Strict authorization: only Super Admin (or explicit publish-public-bulletins permission) can publish Public Bulletins
        if ($requestedPubType === 'public_bulletin' && ! $this->canPublishPublicBulletin($user)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Only authorized Super Admin accounts can publish Public Bulletins visible on the public login page.',
            ], 403);
        }

        $isPublicBulletin = $requestedPubType === 'public_bulletin';
        $audienceType = $isPublicBulletin
            ? 'all'
            : (($validated['audience_type'] ?? 'all') === 'everyone' ? 'all' : ($validated['audience_type'] ?? 'all'));

        $parsedAudiences = $this->normalizeTargetAudiences($request->input('target_audiences'), $validated['target_audience'] ?? null);
        $primaryTarget = $audienceType === 'all' || in_array($audienceType, ['parishioners', 'staff', 'servants'], true)
            ? null
            : ($parsedAudiences[0] ?? ($validated['target_audience'] ?? null));

        if (! empty($validated['expires_at']) && ! empty($validated['published_at'])) {
            if (Carbon::parse($validated['expires_at'])->lte(Carbon::parse($validated['published_at']))) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Expiration date must be after the publication date.',
                ], 422);
            }
        }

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

        $announcement = DB::transaction(function () use (
            $validated,
            $imagePath,
            $attachmentPath,
            $attachmentName,
            $status,
            $requestedPubType,
            $isPublicBulletin,
            $audienceType,
            $primaryTarget,
            $parsedAudiences,
            $publishedAt,
            $user
        ) {
            $record = Announcement::create([
                'title' => trim($validated['title']),
                'category' => $validated['category'],
                'content' => $validated['content'],
                'excerpt' => Str::limit(strip_tags($validated['content']), 220),
                'image_path' => $imagePath,
                'attachment_path' => $attachmentPath,
                'attachment_name' => $attachmentName,
                'status' => $status,
                'publication_type' => $requestedPubType,
                'is_urgent' => (bool) ($validated['is_urgent'] ?? false),
                'is_public' => $isPublicBulletin,
                'audience_type' => $audienceType,
                'target_audience' => $primaryTarget,
                'target_audiences' => ! empty($parsedAudiences) ? $parsedAudiences : null,
                'published_at' => $publishedAt,
                'expires_at' => ! empty($validated['expires_at']) ? Carbon::parse($validated['expires_at']) : null,
                'author_id' => $user->id,
                'author_name' => $user->name,
                'published_by' => $status === 'published' ? $user->id : null,
                'published_by_name' => $status === 'published' ? $user->name : null,
            ]);

            if ($status === 'published') {
                $sendEmail = (bool) ($validated['send_email_alert'] ?? false);
                DB::afterCommit(function () use ($record, $sendEmail) {
                    $this->dispatchTargetedNotifications($record, $sendEmail);
                });
            }

            return $record;
        });

        ActivityLog::record(
            'CREATE_ANNOUNCEMENT',
            'Announcement Center',
            "Created {$announcement->publication_type} '{$announcement->title}' [{$announcement->category}] (Audience: {$announcement->audience_type}".($announcement->target_audience ? ": {$announcement->target_audience}" : '').", Status: {$announcement->status})."
        );

        return response()->json([
            'status' => 'success',
            'message' => $isPublicBulletin
                ? 'Public bulletin saved and published to the login page and community feed.'
                : 'Targeted announcement saved successfully.',
            'announcement' => $this->formatAnnouncement($announcement->loadCount('reads'), true),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $user = $request->user();
        $announcement = Announcement::findOrFail($id);

        $validated = $request->validate([
            'title' => 'sometimes|required|string|min:3|max:255',
            'category' => 'sometimes|required|string|max:80',
            'content' => 'sometimes|required|string|min:5',
            'status' => 'nullable|string|in:draft,scheduled,published,archived',
            'publication_type' => 'nullable|string|in:public_bulletin,targeted',
            'is_urgent' => 'nullable|boolean',
            'is_public' => 'nullable|boolean',
            'audience_type' => 'nullable|string|in:all,everyone,parishioners,staff,servants,ministry,barangay,zone,users',
            'target_audience' => 'nullable|string|max:255',
            'target_audiences' => 'nullable',
            'published_at' => 'nullable|date',
            'expires_at' => 'nullable|date',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp,gif|max:5120',
            'attachment' => 'nullable|file|mimes:pdf,doc,docx|max:10240',
        ]);

        $newPubType = $validated['publication_type']
            ?? (array_key_exists('is_public', $validated)
                ? ((bool) $validated['is_public'] ? 'public_bulletin' : 'targeted')
                : $announcement->publication_type);

        if ($newPubType === 'public_bulletin' && ! $this->canPublishPublicBulletin($user)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Only authorized Super Admin accounts can publish Public Bulletins.',
            ], 403);
        }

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
        $isPublicBulletin = $newPubType === 'public_bulletin';

        $newAudienceType = $isPublicBulletin
            ? 'all'
            : (($validated['audience_type'] ?? $announcement->audience_type) === 'everyone'
                ? 'all'
                : ($validated['audience_type'] ?? $announcement->audience_type));

        $hasAudienceChange = array_key_exists('audience_type', $validated)
            || array_key_exists('target_audience', $validated)
            || $request->has('target_audiences')
            || $newPubType !== $announcement->publication_type;

        $parsedAudiences = $request->has('target_audiences') || array_key_exists('target_audience', $validated)
            ? $this->normalizeTargetAudiences($request->input('target_audiences'), $validated['target_audience'] ?? null)
            : ($announcement->target_audiences ?? ($announcement->target_audience ? [$announcement->target_audience] : []));

        $primaryTarget = $newAudienceType === 'all' || in_array($newAudienceType, ['parishioners', 'staff', 'servants'], true)
            ? null
            : ($parsedAudiences[0] ?? null);

        DB::transaction(function () use (
            $announcement,
            $validated,
            $newStatus,
            $newPubType,
            $isPublicBulletin,
            $newAudienceType,
            $primaryTarget,
            $parsedAudiences,
            $wasPublished,
            $hasAudienceChange,
            $user
        ) {
            $announcement->fill([
                'title' => isset($validated['title']) ? trim($validated['title']) : $announcement->title,
                'category' => $validated['category'] ?? $announcement->category,
                'content' => $validated['content'] ?? $announcement->content,
                'excerpt' => isset($validated['content']) ? Str::limit(strip_tags($validated['content']), 220) : $announcement->excerpt,
                'status' => $newStatus,
                'publication_type' => $newPubType,
                'is_urgent' => array_key_exists('is_urgent', $validated) ? (bool) $validated['is_urgent'] : $announcement->is_urgent,
                'is_public' => $isPublicBulletin,
                'audience_type' => $newAudienceType,
                'target_audience' => $primaryTarget,
                'target_audiences' => ! empty($parsedAudiences) && ! $isPublicBulletin ? $parsedAudiences : null,
                'published_at' => array_key_exists('published_at', $validated)
                    ? ($validated['published_at'] ? Carbon::parse($validated['published_at']) : null)
                    : ($newStatus === 'published' && ! $announcement->published_at ? Carbon::now('Asia/Manila') : $announcement->published_at),
                'expires_at' => array_key_exists('expires_at', $validated)
                    ? ($validated['expires_at'] ? Carbon::parse($validated['expires_at']) : null)
                    : $announcement->expires_at,
                'updated_by' => $user->id,
                'updated_by_name' => $user->name,
                'published_by' => (! $wasPublished && $newStatus === 'published') ? $user->id : $announcement->published_by,
                'published_by_name' => (! $wasPublished && $newStatus === 'published') ? $user->name : $announcement->published_by_name,
            ]);
            $announcement->save();

            // Notify intended recipients on initial publish OR newly added recipients if audience expanded.
            // Deterministic dedupe_key ("announcement:{id}:u{userId}") prevents duplicate notifications on edits!
            if ($newStatus === 'published' && (! $wasPublished || $hasAudienceChange)) {
                DB::afterCommit(function () use ($announcement) {
                    $this->dispatchTargetedNotifications($announcement, false);
                });
            }
        });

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

    /**
     * Dispatch per-user notifications ONLY to the exact intended audience (zero private leaks, zero duplicates).
     */
    protected function dispatchTargetedNotifications(Announcement $announcement, bool $sendEmail): void
    {
        $recipients = $this->resolveTargetUsers($announcement);
        if ($recipients->isEmpty()) {
            return;
        }

        $notifier = app(ParishNotificationService::class);
        $category = $announcement->is_urgent ? 'urgent' : 'announcement';
        $type = $announcement->is_urgent ? 'warning' : 'info';
        $prefix = $announcement->is_urgent ? '[URGENT] ' : ($announcement->publication_type === 'public_bulletin' ? '[Bulletin] ' : '');

        $notifier->notifyUsers(
            users: $recipients,
            title: $prefix.$announcement->title,
            message: Str::limit(strip_tags($announcement->content), 180),
            category: $category,
            type: $type,
            link: '/dashboard?portal=announcements',
            dedupePrefix: "announcement:{$announcement->id}",
        );

        if ($sendEmail) {
            foreach ($recipients->take(50) as $u) {
                if (empty($u->email)) {
                    continue;
                }
                $notifier->notifyUser(
                    userId: $u->id,
                    title: $announcement->title,
                    message: $announcement->content,
                    category: $category,
                    type: $type,
                    link: '/dashboard?portal=announcements',
                    sendEmail: true,
                    recipientEmail: $u->email,
                    recipientName: $u->name,
                    emailDetails: [
                        'Category' => $announcement->category,
                        'Published By' => $announcement->author_name ?? 'Parish Office',
                    ],
                    dedupeKey: "announcement-email:{$announcement->id}:u{$u->id}",
                );
            }
        }
    }

    /**
     * Resolve exact active User recipients for an announcement based on its publication_type and target audience.
     */
    protected function resolveTargetUsers(Announcement $announcement): Collection
    {
        $activeUsers = User::where('status', 'active')->get();

        if ($announcement->publication_type === 'public_bulletin' || $announcement->audience_type === 'all') {
            return $activeUsers;
        }

        $targets = $this->getAudienceTargets($announcement);
        $parishionersById = Parishioner::with('ministries')->get()->keyBy('id');
        $parishionersByEmail = $parishionersById->keyBy(fn (Parishioner $p) => strtolower(trim((string) $p->email)));

        return $activeUsers->filter(function (User $u) use ($announcement, $parishionersById, $parishionersByEmail) {
            $parishioner = ($u->parishioner_id ? $parishionersById->get($u->parishioner_id) : null)
                ?? $parishionersByEmail->get(strtolower(trim((string) $u->email)));
            $myMinistries = $this->resolveUserMinistries($parishioner);

            return $this->announcementMatchesUser($announcement, $u, $parishioner, $myMinistries);
        })->values();
    }

    protected function announcementMatchesUser(Announcement $a, User $user, ?Parishioner $parishioner, array $myMinistries): bool
    {
        if ($a->publication_type === 'public_bulletin' || $a->audience_type === 'all') {
            return true;
        }

        $targets = $this->getAudienceTargets($a);
        $normalizedTargets = array_map(fn ($t) => strtolower(trim((string) $t)), $targets);

        return match ($a->audience_type) {
            'parishioners' => $user->isParishioner() || $parishioner !== null,
            'staff' => $user->isStaff(),
            'servants' => $user->isServant() || ! empty($myMinistries),
            'ministry' => ! empty($myMinistries) && collect($myMinistries)->contains(function (string $mine) use ($normalizedTargets) {
                $mLower = strtolower(trim($mine));
                foreach ($normalizedTargets as $t) {
                    if ($mLower === $t || str_contains($mLower, $t) || str_contains($t, $mLower)) {
                        return true;
                    }
                }

                return false;
            }),
            'barangay' => $parishioner && ! empty($parishioner->barangay) && in_array(strtolower(trim($parishioner->barangay)), $normalizedTargets, true),
            'zone' => $parishioner && ! empty($parishioner->zone) && in_array(strtolower(trim($parishioner->zone)), $normalizedTargets, true),
            'users' => in_array((string) $user->id, array_map('strval', $targets), true),
            default => false,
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

        if ($parishioner->relationLoaded('ministries')) {
            foreach ($parishioner->ministries as $m) {
                $list[] = $m->name;
            }
        } else {
            foreach ($parishioner->ministries()->pluck('name')->all() as $name) {
                $list[] = $name;
            }
        }

        return array_values(array_unique(array_filter($list)));
    }

    protected function normalizeTargetAudiences(mixed $rawArray, ?string $fallbackSingle): array
    {
        $items = [];
        if (is_string($rawArray) && trim($rawArray) !== '') {
            $decoded = json_decode($rawArray, true);
            $items = is_array($decoded) ? $decoded : array_map('trim', explode(',', $rawArray));
        } elseif (is_array($rawArray)) {
            $items = $rawArray;
        }

        if (empty($items) && ! empty($fallbackSingle)) {
            $items = array_map('trim', explode(',', $fallbackSingle));
        }

        return array_values(array_unique(array_filter(array_map(fn ($v) => trim((string) $v), $items))));
    }

    protected function getAudienceTargets(Announcement $a): array
    {
        if (is_array($a->target_audiences) && ! empty($a->target_audiences)) {
            return $a->target_audiences;
        }
        if (! empty($a->target_audience)) {
            return array_values(array_filter(array_map('trim', explode(',', $a->target_audience))));
        }

        return [];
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
            'publication_type' => $a->publication_type ?? ($a->is_public ? 'public_bulletin' : 'targeted'),
            'is_urgent' => (bool) $a->is_urgent,
            'is_public' => (bool) $a->is_public,
            'audience_type' => $a->audience_type,
            'target_audience' => $a->target_audience,
            'target_audiences' => $this->getAudienceTargets($a),
            'published_at' => $a->published_at?->format('Y-m-d H:i'),
            'expires_at' => $a->expires_at?->format('Y-m-d H:i'),
            'author_name' => $a->author_name ?? 'Parish Office',
            'updated_by_name' => $a->updated_by_name,
            'published_by_name' => $a->published_by_name,
            'reads_count' => (int) ($a->reads_count ?? 0),
            'is_read' => $isRead,
            'created_at' => $a->created_at?->format('Y-m-d H:i'),
        ];
    }
}
