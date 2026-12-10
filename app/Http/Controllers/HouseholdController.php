<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Household;
use App\Models\Parishioner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class HouseholdController extends Controller
{
    protected function authorizeView(Request $request): void
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isStaff() && ! $user->can('view-households') && ! $user->isParishioner()) {
            abort(403, 'Unauthorized to view household records.');
        }
    }

    protected function authorizeManage(Request $request): void
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isAdmin() && ! $user->isStaff() && ! $user->can('manage-households')) {
            abort(403, 'Unauthorized: Only parish staff and administrators can manage households.');
        }
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeView($request);
        $user = $request->user();

        $query = Household::with(['members', 'representative'])->orderBy('family_name');

        // Parishioners can only see their own household (RA 10173 privacy isolation)
        if (! $user->isStaff() && ! $user->can('view-households')) {
            $myParishioner = Parishioner::query()
                ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
                ->orWhere('email', strtolower(trim((string) $user->email)))
                ->first();

            if (! $myParishioner || ! $myParishioner->household_id) {
                return response()->json(['status' => 'success', 'households' => []]);
            }
            $query->where('id', $myParishioner->household_id);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(family_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(household_code) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(barangay, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(address, \'\')) LIKE ?', [$like]);
            });
        }

        if ($barangay = trim((string) $request->query('barangay', ''))) {
            if ($barangay !== 'All') {
                $query->where('barangay', $barangay);
            }
        }

        if ($zone = trim((string) $request->query('zone', ''))) {
            if ($zone !== 'All') {
                $query->where('zone', $zone);
            }
        }

        $households = $query->get()->map(fn (Household $h) => $this->formatHousehold($h));

        return response()->json([
            'status' => 'success',
            'households' => $households,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $request->merge([
            'family_name' => trim((string) $request->input('family_name', '')),
            'contact_number' => $request->filled('contact_number')
                ? preg_replace('/[^\d]/', '', (string) $request->input('contact_number'))
                : null,
        ]);

        $validated = $request->validate([
            'family_name' => ['required', 'string', 'min:2', 'max:150', 'regex:/^[\p{L}\s.\-\',&]+$/u'],
            'representative_parishioner_id' => 'nullable|string|exists:parishioners,id',
            'address' => 'nullable|string|max:500',
            'barangay' => 'nullable|string|max:120',
            'zone' => 'nullable|string|in:Zone 1,Zone 2,Zone 3,Zone 4,Zone 5',
            'gkk' => 'nullable|string|max:150',
            'contact_number' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'notes' => 'nullable|string|max:1000',
            'member_ids' => 'nullable|array',
            'member_ids.*' => 'string|exists:parishioners,id',
        ], [
            'family_name.required' => 'Household / Family Name is required.',
            'family_name.regex' => 'Household name must contain letters and valid name punctuation only.',
            'contact_number.regex' => 'Contact number must be an 11-digit Philippine mobile number starting with 09.',
        ]);

        $household = DB::transaction(function () use ($validated) {
            $year = date('Y');
            $prefix = "HH-{$year}-";
            $next = (Household::max('id') ?? 0) + 1;
            $code = $prefix.str_pad((string) $next, 3, '0', STR_PAD_LEFT);
            while (Household::where('household_code', $code)->exists()) {
                $next++;
                $code = $prefix.str_pad((string) $next, 3, '0', STR_PAD_LEFT);
            }

            $household = Household::create([
                'household_code' => $code,
                'family_name' => trim($validated['family_name']),
                'representative_parishioner_id' => $validated['representative_parishioner_id'] ?? null,
                'address' => $validated['address'] ?? null,
                'barangay' => $validated['barangay'] ?? null,
                'zone' => $validated['zone'] ?? null,
                'gkk' => $validated['gkk'] ?? null,
                'contact_number' => $validated['contact_number'] ?? null,
                'notes' => $validated['notes'] ?? null,
                'is_active' => true,
            ]);

            $memberIds = collect($validated['member_ids'] ?? []);
            if (! empty($validated['representative_parishioner_id'])) {
                $memberIds->push($validated['representative_parishioner_id']);
            }
            $memberIds = $memberIds->unique()->values();

            foreach ($memberIds as $pid) {
                $role = ($pid === ($validated['representative_parishioner_id'] ?? null)) ? 'Head of Family' : 'Member';
                Parishioner::where('id', $pid)->update([
                    'household_id' => $household->id,
                    'household_role' => $role,
                ]);
            }

            return $household->load(['members', 'representative']);
        });

        ActivityLog::record(
            'CREATE_HOUSEHOLD',
            'Household Management',
            "Registered household '{$household->family_name}' ({$household->household_code}) with {$household->members->count()} member(s)."
        );

        return response()->json([
            'status' => 'success',
            'message' => "Household '{$household->family_name}' created successfully.",
            'household' => $this->formatHousehold($household),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $household = Household::findOrFail($id);

        $request->merge([
            'family_name' => trim((string) $request->input('family_name', '')),
            'contact_number' => $request->filled('contact_number')
                ? preg_replace('/[^\d]/', '', (string) $request->input('contact_number'))
                : null,
        ]);

        $validated = $request->validate([
            'family_name' => ['required', 'string', 'min:2', 'max:150', 'regex:/^[\p{L}\s.\-\',&]+$/u'],
            'representative_parishioner_id' => 'nullable|string|exists:parishioners,id',
            'address' => 'nullable|string|max:500',
            'barangay' => 'nullable|string|max:120',
            'zone' => 'nullable|string|in:Zone 1,Zone 2,Zone 3,Zone 4,Zone 5',
            'gkk' => 'nullable|string|max:150',
            'contact_number' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'notes' => 'nullable|string|max:1000',
            'is_active' => 'nullable|boolean',
        ], [
            'family_name.regex' => 'Household name must contain letters and valid name punctuation only.',
            'contact_number.regex' => 'Contact number must be an 11-digit Philippine mobile number starting with 09.',
        ]);

        DB::transaction(function () use ($household, $validated) {
            $household->update([
                'family_name' => trim($validated['family_name']),
                'representative_parishioner_id' => $validated['representative_parishioner_id'] ?? null,
                'address' => $validated['address'] ?? null,
                'barangay' => $validated['barangay'] ?? null,
                'zone' => $validated['zone'] ?? null,
                'gkk' => $validated['gkk'] ?? null,
                'contact_number' => $validated['contact_number'] ?? null,
                'notes' => $validated['notes'] ?? null,
                'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $household->is_active,
            ]);

            if (! empty($validated['representative_parishioner_id'])) {
                Parishioner::where('id', $validated['representative_parishioner_id'])->update([
                    'household_id' => $household->id,
                    'household_role' => 'Head of Family',
                ]);
            }
        });

        $household->load(['members', 'representative']);

        ActivityLog::record(
            'UPDATE_HOUSEHOLD',
            'Household Management',
            "Updated household '{$household->family_name}' ({$household->household_code})."
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Household updated successfully.',
            'household' => $this->formatHousehold($household),
        ]);
    }

    public function addMember(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $household = Household::findOrFail($id);

        $validated = $request->validate([
            'parishioner_id' => 'required|string|exists:parishioners,id',
            'household_role' => 'nullable|string|max:50',
            'set_as_representative' => 'nullable|boolean',
        ]);

        $parishioner = Parishioner::findOrFail($validated['parishioner_id']);
        $role = ! empty($validated['set_as_representative'])
            ? 'Head of Family'
            : ($validated['household_role'] ?? 'Member');

        $parishioner->update([
            'household_id' => $household->id,
            'household_role' => $role,
        ]);

        if (! empty($validated['set_as_representative'])) {
            $household->update(['representative_parishioner_id' => $parishioner->id]);
        }

        $household->load(['members', 'representative']);

        ActivityLog::record(
            'ADD_HOUSEHOLD_MEMBER',
            'Household Management',
            "Linked parishioner {$parishioner->name} to household '{$household->family_name}' as {$role}."
        );

        return response()->json([
            'status' => 'success',
            'message' => "{$parishioner->name} added to {$household->family_name}.",
            'household' => $this->formatHousehold($household),
        ]);
    }

    public function removeMember(Request $request, int $id, string $parishionerId): JsonResponse
    {
        $this->authorizeManage($request);
        $household = Household::findOrFail($id);
        $parishioner = Parishioner::where('id', $parishionerId)->where('household_id', $household->id)->firstOrFail();

        $parishioner->update([
            'household_id' => null,
            'household_role' => null,
        ]);

        if ($household->representative_parishioner_id === $parishioner->id) {
            $household->update(['representative_parishioner_id' => null]);
        }

        $household->load(['members', 'representative']);

        ActivityLog::record(
            'REMOVE_HOUSEHOLD_MEMBER',
            'Household Management',
            "Removed {$parishioner->name} from household '{$household->family_name}'."
        );

        return response()->json([
            'status' => 'success',
            'message' => "{$parishioner->name} removed from {$household->family_name}.",
            'household' => $this->formatHousehold($household),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->authorizeManage($request);
        $household = Household::findOrFail($id);
        $name = $household->family_name;

        DB::transaction(function () use ($household) {
            Parishioner::where('household_id', $household->id)->update([
                'household_id' => null,
                'household_role' => null,
            ]);
            $household->delete();
        });

        ActivityLog::record('DELETE_HOUSEHOLD', 'Household Management', "Deleted household '{$name}'.");

        return response()->json([
            'status' => 'success',
            'message' => "Household '{$name}' deleted.",
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $this->authorizeManage($request);
        $households = Household::with(['members', 'representative'])->orderBy('family_name')->get();

        ActivityLog::record('EXPORT_HOUSEHOLDS', 'Household Management', 'Exported parish households directory to CSV.');

        return response()->streamDownload(function () use ($households) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Household Code', 'Family Name', 'Representative', 'Barangay', 'Zone', 'GKK', 'Address', 'Contact Number', 'Members Count', 'Member Names']);
            foreach ($households as $h) {
                fputcsv($out, [
                    $h->household_code,
                    $h->family_name,
                    $h->representative?->name ?? 'Unassigned',
                    $h->barangay ?? '',
                    $h->zone ?? '',
                    $h->gkk ?? '',
                    $h->address ?? '',
                    $h->contact_number ?? '',
                    $h->members->count(),
                    $h->members->pluck('name')->implode('; '),
                ]);
            }
            fclose($out);
        }, 'parish-households-'.date('Y-m-d').'.csv', ['Content-Type' => 'text/csv']);
    }

    protected function formatHousehold(Household $h): array
    {
        return [
            'id' => $h->id,
            'household_code' => $h->household_code,
            'family_name' => $h->family_name,
            'representative_parishioner_id' => $h->representative_parishioner_id,
            'representative_name' => $h->representative?->name,
            'address' => $h->address ?? '',
            'barangay' => $h->barangay ?? '',
            'zone' => $h->zone ?? '',
            'gkk' => $h->gkk ?? '',
            'contact_number' => $h->contact_number ?? '',
            'notes' => $h->notes ?? '',
            'is_active' => (bool) $h->is_active,
            'members_count' => $h->members->count(),
            'members' => $h->members->map(fn (Parishioner $m) => [
                'id' => $m->id,
                'memberId' => $m->member_id,
                'name' => $m->name,
                'email' => $m->email,
                'phone' => $m->phone,
                'ministry' => $m->ministry ?: 'None',
                'household_role' => $m->household_role ?: 'Member',
                'membership_status' => $m->membership_status ?? ($m->is_active ? 'Active' : 'Inactive'),
            ])->values()->all(),
        ];
    }
}
