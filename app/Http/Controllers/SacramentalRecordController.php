<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Parishioner;
use App\Models\SacramentalRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SacramentalRecordController extends Controller
{
    protected function canManage(?object $user): bool
    {
        if (! $user) {
            return false;
        }

        return $user->isSuperAdmin()
            || $user->can('edit-parishioner')
            || $user->can('edit members')
            || $user->can('create-parishioner')
            || $user->can('create members');
    }

    protected function canViewForParishioner(?object $user, Parishioner $parishioner): bool
    {
        if (! $user) {
            return false;
        }
        if ($this->canManage($user) || $user->can('view-parishioners-database') || $user->can('view members')) {
            return true;
        }

        // Parishioner / Servant may read ONLY their own sacramental records (RA 10173)
        if ($user->parishioner_id && $user->parishioner_id === $parishioner->id) {
            return true;
        }

        return ! empty($user->email) && ! empty($parishioner->email)
            && strtolower(trim($user->email)) === strtolower(trim($parishioner->email));
    }

    protected function formatRecord(SacramentalRecord $r): array
    {
        return [
            'id' => $r->id,
            'parishioner_id' => $r->parishioner_id,
            'sacrament_type' => $r->sacrament_type,
            'sacrament_date' => $r->sacrament_date?->format('Y-m-d'),
            'church_parish' => $r->church_parish,
            'certificate_number' => $r->certificate_number,
            'has_document' => ! empty($r->document_path),
            'document_name' => $r->document_name,
            'verification_status' => $r->verification_status,
            'verified_by_name' => $r->verifier?->name,
            'verified_at' => $r->verified_at?->format('Y-m-d H:i'),
            'notes' => $r->notes,
            'created_at' => $r->created_at?->format('Y-m-d H:i'),
        ];
    }

    public function index(Request $request, string $parishionerId): JsonResponse
    {
        $parishioner = Parishioner::findOrFail($parishionerId);
        if (! $this->canViewForParishioner($request->user(), $parishioner)) {
            abort(403, 'Unauthorized: You do not have permission to view these sacramental records.');
        }

        $records = SacramentalRecord::with('verifier')
            ->where('parishioner_id', $parishioner->id)
            ->orderBy('sacrament_date')
            ->orderBy('id')
            ->get()
            ->map(fn (SacramentalRecord $r) => $this->formatRecord($r));

        return response()->json([
            'success' => true,
            'records' => $records,
            'types' => SacramentalRecord::TYPES,
        ]);
    }

    public function store(Request $request, string $parishionerId): JsonResponse
    {
        $user = $request->user();
        if (! $this->canManage($user)) {
            abort(403, 'Unauthorized: Permission to manage sacramental records is required.');
        }

        $parishioner = Parishioner::findOrFail($parishionerId);

        $validated = $request->validate([
            'sacrament_type' => 'required|string|in:'.implode(',', SacramentalRecord::TYPES),
            'sacrament_date' => 'nullable|date|before_or_equal:today',
            'church_parish' => 'nullable|string|max:180',
            'certificate_number' => 'nullable|string|max:100',
            'notes' => 'nullable|string|max:1000',
            'document' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ]);

        $docPath = null;
        $docName = null;
        if ($request->hasFile('document')) {
            $file = $request->file('document');
            $docName = $file->getClientOriginalName();
            $docPath = $file->store('private/sacramental-documents', 'local');
        }

        $record = SacramentalRecord::create([
            'parishioner_id' => $parishioner->id,
            'sacrament_type' => $validated['sacrament_type'],
            'sacrament_date' => $validated['sacrament_date'] ?? null,
            'church_parish' => ! empty($validated['church_parish']) ? trim($validated['church_parish']) : null,
            'certificate_number' => ! empty($validated['certificate_number']) ? trim($validated['certificate_number']) : null,
            'document_path' => $docPath,
            'document_name' => $docName,
            'verification_status' => 'pending',
            'created_by' => $user->id,
            'notes' => ! empty($validated['notes']) ? trim($validated['notes']) : null,
        ]);

        ActivityLog::record(
            'ADD_SACRAMENTAL_RECORD',
            'Sacramental Records',
            "Added {$record->sacrament_type} record for {$parishioner->name} ({$parishioner->member_id})."
        );

        return response()->json([
            'success' => true,
            'message' => "{$record->sacrament_type} record added.",
            'record' => $this->formatRecord($record->load('verifier')),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $this->canManage($user)) {
            abort(403, 'Unauthorized: Permission to update sacramental records is required.');
        }

        $record = SacramentalRecord::with('parishioner')->findOrFail($id);

        $validated = $request->validate([
            'sacrament_type' => 'sometimes|required|string|in:'.implode(',', SacramentalRecord::TYPES),
            'sacrament_date' => 'nullable|date|before_or_equal:today',
            'church_parish' => 'nullable|string|max:180',
            'certificate_number' => 'nullable|string|max:100',
            'notes' => 'nullable|string|max:1000',
            'document' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ]);

        $updates = [
            'sacrament_type' => $validated['sacrament_type'] ?? $record->sacrament_type,
            'sacrament_date' => array_key_exists('sacrament_date', $validated) ? $validated['sacrament_date'] : $record->sacrament_date,
            'church_parish' => array_key_exists('church_parish', $validated) ? (trim((string) $validated['church_parish']) ?: null) : $record->church_parish,
            'certificate_number' => array_key_exists('certificate_number', $validated) ? (trim((string) $validated['certificate_number']) ?: null) : $record->certificate_number,
            'notes' => array_key_exists('notes', $validated) ? (trim((string) $validated['notes']) ?: null) : $record->notes,
        ];

        if ($request->hasFile('document')) {
            if ($record->document_path && Storage::disk('local')->exists($record->document_path)) {
                Storage::disk('local')->delete($record->document_path);
            }
            $file = $request->file('document');
            $updates['document_name'] = $file->getClientOriginalName();
            $updates['document_path'] = $file->store('private/sacramental-documents', 'local');
        }

        $record->update($updates);

        ActivityLog::record(
            'UPDATE_SACRAMENTAL_RECORD',
            'Sacramental Records',
            "Updated {$record->sacrament_type} record #{$record->id} for {$record->parishioner?->name}."
        );

        return response()->json([
            'success' => true,
            'message' => 'Sacramental record updated.',
            'record' => $this->formatRecord($record->fresh()->load('verifier')),
        ]);
    }

    public function verify(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $this->canManage($user)) {
            abort(403, 'Unauthorized: Permission to verify sacramental records is required.');
        }

        $record = SacramentalRecord::with('parishioner')->findOrFail($id);
        $validated = $request->validate([
            'verification_status' => 'required|string|in:pending,verified,rejected',
            'notes' => 'nullable|string|max:1000',
        ]);

        $status = $validated['verification_status'];
        $record->update([
            'verification_status' => $status,
            'verified_by' => $status === 'verified' ? $user->id : null,
            'verified_at' => $status === 'verified' ? now() : null,
            'notes' => array_key_exists('notes', $validated) ? (trim((string) $validated['notes']) ?: $record->notes) : $record->notes,
        ]);

        ActivityLog::record(
            'VERIFY_SACRAMENTAL_RECORD',
            'Sacramental Records',
            "Set {$record->sacrament_type} record #{$record->id} for {$record->parishioner?->name} to '{$status}'."
        );

        return response()->json([
            'success' => true,
            'message' => "Sacramental record marked as {$status}.",
            'record' => $this->formatRecord($record->fresh()->load('verifier')),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (! $this->canManage($user)) {
            abort(403, 'Unauthorized: Permission to delete sacramental records is required.');
        }

        $record = SacramentalRecord::with('parishioner')->findOrFail($id);
        if ($record->document_path && Storage::disk('local')->exists($record->document_path)) {
            Storage::disk('local')->delete($record->document_path);
        }

        $label = "{$record->sacrament_type} (#{$record->id}) for {$record->parishioner?->name}";
        $record->delete();

        ActivityLog::record('DELETE_SACRAMENTAL_RECORD', 'Sacramental Records', "Deleted {$label}.");

        return response()->json([
            'success' => true,
            'message' => 'Sacramental record deleted.',
        ]);
    }

    public function downloadDocument(Request $request, int $id)
    {
        $record = SacramentalRecord::with('parishioner')->findOrFail($id);
        if (! $record->parishioner || ! $this->canViewForParishioner($request->user(), $record->parishioner)) {
            abort(403, 'Unauthorized: You cannot access this private sacramental document.');
        }

        if (! $record->document_path || ! Storage::disk('local')->exists($record->document_path)) {
            abort(404, 'Supporting document not found.');
        }

        return Storage::disk('local')->download($record->document_path, $record->document_name ?: 'sacramental-certificate.pdf');
    }
}
