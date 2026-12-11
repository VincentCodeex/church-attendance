<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\AttendanceRecord;
use App\Models\Ministry;
use App\Models\Parishioner;
use App\Services\RoleSynchronizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MinistryController extends Controller
{
    protected function authorizeManage(Request $request): void
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isSuperAdmin() && ! $user->can('manage-ministries')) {
            abort(403, 'Unauthorized: Permission to manage ministries is required.');
        }
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isSuperAdmin() && ! $user->can('view-ministries') && ! $user->can('manage-ministries')) {
            abort(403, 'Unauthorized: Permission to view ministries is required.');
        }

        $canManageAll = $user->isSuperAdmin() || $user->can('manage-ministries');
        $query = Ministry::with(['coordinator', 'parishioners'])->orderBy('name');

        // Non-managers (e.g., Servants viewing "My Ministry") see only ministries they belong to
        if (! $canManageAll) {
            $myParishioner = Parishioner::query()
                ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
                ->orWhereRaw('LOWER(email) = ?', [strtolower(trim((string) $user->email))])
                ->first();

            if ($myParishioner) {
                $myMinistryIds = $myParishioner->ministries()->pluck('ministries.id')->all();
                $query->where(function ($q) use ($myMinistryIds, $myParishioner) {
                    if (! empty($myMinistryIds)) {
                        $q->whereIn('id', $myMinistryIds);
                    }
                    if (! empty($myParishioner->ministry) && strtolower($myParishioner->ministry) !== 'none') {
                        $q->orWhere('name', $myParishioner->ministry);
                    }
                    if (empty($myMinistryIds) && (empty($myParishioner->ministry) || strtolower($myParishioner->ministry) === 'none')) {
                        $q->whereRaw('1 = 0');
                    }
                });
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        $ministries = $query->get();
        $attendanceCounts = AttendanceRecord::query()
            ->selectRaw('ministry, COUNT(*) as total')
            ->groupBy('ministry')
            ->pluck('total', 'ministry');

        $formatted = $ministries->map(function (Ministry $m) use ($attendanceCounts) {
            return $this->formatMinistry($m, (int) ($attendanceCounts[$m->name] ?? 0));
        });

        return response()->json([
            'status' => 'success',
            'ministries' => $formatted,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $validated = $request->validate([
            'name' => 'required|string|min:2|max:120|unique:ministries,name',
            'description' => 'nullable|string|max:1000',
            'coordinator_parishioner_id' => 'nullable|string|exists:parishioners,id',
            'coordinator_name' => 'nullable|string|max:150',
            'meeting_schedule' => 'nullable|string|max:255',
        ]);

        $coordName = $validated['coordinator_name'] ?? null;
        if (! empty($validated['coordinator_parishioner_id']) && ! $coordName) {
            $coordName = Parishioner::find($validated['coordinator_parishioner_id'])?->name;
        }

        $ministry = Ministry::create([
            'name' => trim($validated['name']),
            'slug' => Str::slug($validated['name']),
            'description' => $validated['description'] ?? null,
            'coordinator_parishioner_id' => $validated['coordinator_parishioner_id'] ?? null,
            'coordinator_name' => $coordName,
            'meeting_schedule' => $validated['meeting_schedule'] ?? null,
            'is_active' => true,
        ]);

        ActivityLog::record('CREATE_MINISTRY', 'Ministry Management', "Created ministry '{$ministry->name}'.");

        return response()->json([
            'status' => 'success',
            'message' => "Ministry '{$ministry->name}' created.",
            'ministry' => $this->formatMinistry($ministry->load(['coordinator', 'parishioners']), 0),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $ministry = Ministry::findOrFail($id);

        $validated = $request->validate([
            'name' => "sometimes|required|string|min:2|max:120|unique:ministries,name,{$id}",
            'description' => 'nullable|string|max:1000',
            'coordinator_parishioner_id' => 'nullable|string|exists:parishioners,id',
            'coordinator_name' => 'nullable|string|max:150',
            'meeting_schedule' => 'nullable|string|max:255',
            'is_active' => 'nullable|boolean',
        ]);

        $coordName = $validated['coordinator_name'] ?? $ministry->coordinator_name;
        if (! empty($validated['coordinator_parishioner_id'])) {
            $coordName = Parishioner::find($validated['coordinator_parishioner_id'])?->name ?? $coordName;
        }

        $wasActive = (bool) $ministry->is_active;
        $ministry->update([
            'name' => isset($validated['name']) ? trim($validated['name']) : $ministry->name,
            'slug' => isset($validated['name']) ? Str::slug($validated['name']) : $ministry->slug,
            'description' => array_key_exists('description', $validated) ? $validated['description'] : $ministry->description,
            'coordinator_parishioner_id' => array_key_exists('coordinator_parishioner_id', $validated) ? $validated['coordinator_parishioner_id'] : $ministry->coordinator_parishioner_id,
            'coordinator_name' => $coordName,
            'meeting_schedule' => array_key_exists('meeting_schedule', $validated) ? $validated['meeting_schedule'] : $ministry->meeting_schedule,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $ministry->is_active,
        ]);

        if ($wasActive !== (bool) $ministry->is_active) {
            $syncService = app(RoleSynchronizationService::class);
            foreach ($ministry->parishioners as $member) {
                $syncService->syncForParishioner($member, 'ministry_status_changed');
            }
        }

        ActivityLog::record('UPDATE_MINISTRY', 'Ministry Management', "Updated ministry '{$ministry->name}'.");

        return response()->json([
            'status' => 'success',
            'message' => 'Ministry updated.',
            'ministry' => $this->formatMinistry($ministry->load(['coordinator', 'parishioners']), AttendanceRecord::where('ministry', $ministry->name)->count()),
        ]);
    }

    public function addMember(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $ministry = Ministry::findOrFail($id);

        $validated = $request->validate([
            'parishioner_id' => 'required|string|exists:parishioners,id',
            'role_in_ministry' => 'nullable|string|max:60',
            'is_primary' => 'nullable|boolean',
        ]);

        $parishioner = Parishioner::findOrFail($validated['parishioner_id']);
        $isPrimary = (bool) ($validated['is_primary'] ?? (empty($parishioner->ministry) || strtolower($parishioner->ministry) === 'none'));

        $ministry->parishioners()->syncWithoutDetaching([
            $parishioner->id => [
                'role_in_ministry' => $validated['role_in_ministry'] ?? 'Member',
                'is_primary' => $isPrimary,
                'joined_at' => now()->toDateString(),
            ],
        ]);

        if ($isPrimary || empty($parishioner->ministry) || strtolower($parishioner->ministry) === 'none') {
            $parishioner->update(['ministry' => $ministry->name]);
        }

        $roleSync = app(RoleSynchronizationService::class)->syncForParishioner($parishioner, 'ministry_assigned');

        $roleLabel = $validated['role_in_ministry'] ?? 'Member';
        ActivityLog::record(
            'ASSIGN_MINISTRY_MEMBER',
            'Ministry Management',
            "Assigned {$parishioner->name} to {$ministry->name} ({$roleLabel})."
        );

        return response()->json([
            'status' => 'success',
            'message' => "{$parishioner->name} added to {$ministry->name}.",
            'role_sync' => $roleSync,
            'ministry' => $this->formatMinistry($ministry->load(['coordinator', 'parishioners']), AttendanceRecord::where('ministry', $ministry->name)->count()),
        ]);
    }

    public function removeMember(Request $request, int $id, string $parishionerId): JsonResponse
    {
        $this->authorizeManage($request);
        $ministry = Ministry::findOrFail($id);
        $parishioner = Parishioner::findOrFail($parishionerId);

        $ministry->parishioners()->detach($parishioner->id);

        // Keep primary ministry column synced with remaining ministries (or 'None' if none left)
        $remaining = $parishioner->ministries()->where('ministries.is_active', true)->first();
        if (! $remaining || strtolower((string) $parishioner->ministry) === strtolower($ministry->name)) {
            $parishioner->ministry = $remaining ? $remaining->name : 'None';
            $parishioner->saveQuietly();
        }

        $roleSync = app(RoleSynchronizationService::class)->syncForParishioner($parishioner, 'ministry_removed');

        ActivityLog::record('REMOVE_MINISTRY_MEMBER', 'Ministry Management', "Removed {$parishioner->name} from {$ministry->name}.");

        return response()->json([
            'status' => 'success',
            'message' => "{$parishioner->name} removed from {$ministry->name}.",
            'role_sync' => $roleSync,
            'ministry' => $this->formatMinistry($ministry->load(['coordinator', 'parishioners']), AttendanceRecord::where('ministry', $ministry->name)->count()),
        ]);
    }

    public function transferMember(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $fromMinistry = Ministry::findOrFail($id);

        $validated = $request->validate([
            'parishioner_id' => 'required|string|exists:parishioners,id',
            'target_ministry_id' => 'required|integer|exists:ministries,id|different:id',
        ]);

        $parishioner = Parishioner::findOrFail($validated['parishioner_id']);
        $toMinistry = Ministry::findOrFail($validated['target_ministry_id']);

        $fromMinistry->parishioners()->detach($parishioner->id);
        $toMinistry->parishioners()->syncWithoutDetaching([
            $parishioner->id => [
                'role_in_ministry' => 'Member',
                'is_primary' => true,
                'joined_at' => now()->toDateString(),
            ],
        ]);
        $parishioner->update(['ministry' => $toMinistry->name]);
        $roleSync = app(RoleSynchronizationService::class)->syncForParishioner($parishioner, 'ministry_transferred');

        ActivityLog::record(
            'TRANSFER_MINISTRY_MEMBER',
            'Ministry Management',
            "Transferred {$parishioner->name} from {$fromMinistry->name} to {$toMinistry->name}."
        );

        return response()->json([
            'status' => 'success',
            'message' => "Transferred {$parishioner->name} to {$toMinistry->name}.",
            'role_sync' => $roleSync,
        ]);
    }

    protected function formatMinistry(Ministry $m, int $attendanceCount): array
    {
        return [
            'id' => $m->id,
            'name' => $m->name,
            'slug' => $m->slug,
            'description' => $m->description ?? '',
            'coordinator_parishioner_id' => $m->coordinator_parishioner_id,
            'coordinator_name' => $m->coordinator?->name ?? $m->coordinator_name ?? 'Unassigned',
            'meeting_schedule' => $m->meeting_schedule ?? '',
            'is_active' => (bool) $m->is_active,
            'members_count' => $m->parishioners->count(),
            'attendance_count' => $attendanceCount,
            'members' => $m->parishioners->map(fn (Parishioner $p) => [
                'id' => $p->id,
                'memberId' => $p->member_id,
                'name' => $p->name,
                'zone' => $p->zone,
                'gkk' => $p->gkk,
                'email' => $p->email,
                'phone' => $p->phone,
                'role_in_ministry' => $p->pivot->role_in_ministry ?? 'Member',
                'is_primary' => (bool) ($p->pivot->is_primary ?? false),
                'joined_at' => $p->pivot->joined_at,
            ])->values()->all(),
        ];
    }
}
