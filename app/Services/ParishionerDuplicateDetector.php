<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Appointment;
use App\Models\AttendanceRecord;
use App\Models\EventRegistration;
use App\Models\Household;
use App\Models\MassSlotAssignment;
use App\Models\Parishioner;
use App\Models\SacramentalRecord;
use App\Models\User;
use App\Support\ParishionerNameFormatter;
use Illuminate\Support\Facades\DB;

class ParishionerDuplicateDetector
{
    /**
     * Find potential duplicate parishioners using structured name, DOB, normalized phone, email, and household.
     *
     * @return array<int, array<string, mixed>>
     */
    public function findPotentialDuplicates(array $input, ?string $excludeId = null): array
    {
        $first = strtolower(ParishionerNameFormatter::cleanPart($input['first_name'] ?? $input['firstName'] ?? null));
        $middle = strtolower(ParishionerNameFormatter::cleanOptionalPart($input['middle_name'] ?? $input['middleName'] ?? null));
        $last = strtolower(ParishionerNameFormatter::cleanPart($input['last_name'] ?? $input['lastName'] ?? null));
        $ext = strtolower(ParishionerNameFormatter::cleanExtension($input['name_extension'] ?? $input['nameExtension'] ?? null));
        $fullName = strtolower(ParishionerNameFormatter::cleanPart(
            $input['name'] ?? ParishionerNameFormatter::format($first, $middle, $last, $ext)
        ));
        $dob = trim((string) ($input['date_of_birth'] ?? $input['dateOfBirth'] ?? ''));
        $email = strtolower(trim((string) ($input['email'] ?? '')));
        $phone = ParishionerNameFormatter::normalizePhilippinePhone($input['phone'] ?? null);
        $householdId = $input['household_id'] ?? $input['householdId'] ?? null;

        if ($fullName === '' && $first === '' && $last === '' && $email === '' && ! $phone) {
            return [];
        }

        $candidates = Parishioner::with('household')
            ->whereNull('merged_into_id')
            ->when($excludeId, fn ($q) => $q->where('id', '!=', $excludeId))
            ->get();

        $matches = [];

        foreach ($candidates as $candidate) {
            $score = 0;
            $reasons = [];

            $candFull = strtolower(ParishionerNameFormatter::cleanPart($candidate->name));
            $candFirst = strtolower(ParishionerNameFormatter::cleanPart($candidate->first_name));
            $candMiddle = strtolower(ParishionerNameFormatter::cleanOptionalPart($candidate->middle_name));
            $candLast = strtolower(ParishionerNameFormatter::cleanPart($candidate->last_name));
            $candExt = strtolower(ParishionerNameFormatter::cleanExtension($candidate->name_extension));
            $candDob = $candidate->date_of_birth ? $candidate->date_of_birth->format('Y-m-d') : '';
            $candEmail = strtolower(trim((string) ($candidate->email ?? '')));
            $candPhone = ParishionerNameFormatter::normalizePhilippinePhone($candidate->phone);

            if ($email !== '' && $candEmail !== '' && $email === $candEmail) {
                $score += 60;
                $reasons[] = 'Matching email address';
            }

            if ($phone !== null && $candPhone !== null && $phone === $candPhone) {
                $score += 45;
                $reasons[] = 'Matching mobile number';
            }

            if ($fullName !== '' && $candFull !== '' && $fullName === $candFull) {
                $score += 50;
                $reasons[] = 'Exact full name match';
            } elseif ($first !== '' && $last !== '' && $candFirst === $first && $candLast === $last) {
                $score += 45;
                $reasons[] = 'Matching first & last name';
                if ($middle !== '' && $candMiddle !== '' && $middle === $candMiddle) {
                    $score += 10;
                    $reasons[] = 'Matching middle name';
                }
                if ($ext !== '' && $candExt !== '' && $ext === $candExt) {
                    $score += 5;
                }
            } elseif ($first !== '' && $last !== '' && $candFull !== '' && str_contains($candFull, $first) && str_contains($candFull, $last)) {
                $score += 35;
                $reasons[] = 'Similar name components';
            }

            if ($dob !== '' && $candDob !== '' && $dob === $candDob) {
                if ($score > 0) {
                    $score += 30;
                    $reasons[] = 'Same date of birth';
                }
            }

            if ($householdId && $candidate->household_id && (int) $householdId === (int) $candidate->household_id && $score >= 30) {
                $score += 15;
                $reasons[] = 'Same household';
            }

            if ($score >= 35) {
                $matches[] = [
                    'id' => $candidate->id,
                    'memberId' => $candidate->member_id,
                    'name' => $candidate->name,
                    'dateOfBirth' => $candDob ?: null,
                    'phone' => $candidate->phone,
                    'email' => $candidate->email,
                    'zone' => $candidate->zone,
                    'gkk' => $candidate->gkk,
                    'ministry' => $candidate->ministry,
                    'householdName' => $candidate->household?->family_name,
                    'score' => min(100, $score),
                    'confidence' => $score >= 60 ? 'high' : 'medium',
                    'reasons' => $reasons,
                ];
            }
        }

        usort($matches, fn ($a, $b) => $b['score'] <=> $a['score']);

        return array_slice($matches, 0, 8);
    }

    /**
     * Safely merge a duplicate parishioner record into a primary record inside a transaction,
     * preserving all attendance, ministry, household, appointment, event, and sacramental records.
     */
    public function mergeRecords(Parishioner $primary, Parishioner $duplicate, User $actor): Parishioner
    {
        return DB::transaction(function () use ($primary, $duplicate, $actor) {
            // 1. Reassign Attendance Records (avoiding duplicate entries on the same mass_id)
            $existingMassIds = AttendanceRecord::where('parishioner_id', $primary->id)
                ->whereNotNull('mass_id')
                ->pluck('mass_id')
                ->flip()
                ->all();

            foreach (AttendanceRecord::where('parishioner_id', $duplicate->id)->get() as $att) {
                if ($att->mass_id && isset($existingMassIds[$att->mass_id])) {
                    $att->delete();

                    continue;
                }
                $att->update([
                    'parishioner_id' => $primary->id,
                    'parishioner_name' => $primary->name,
                    'member_id' => $primary->member_id,
                ]);
            }

            // 2. Reassign Mass Slot Assignments (deduplicating per slot)
            $existingSlotIds = MassSlotAssignment::where('parishioner_id', $primary->id)
                ->pluck('mass_ministry_slot_id')
                ->flip()
                ->all();

            foreach (MassSlotAssignment::where('parishioner_id', $duplicate->id)->get() as $assign) {
                if (isset($existingSlotIds[$assign->mass_ministry_slot_id])) {
                    $assign->delete();

                    continue;
                }
                $assign->update(['parishioner_id' => $primary->id]);
            }

            // 3. Merge Ministry Memberships without duplicating pivot rows
            foreach ($duplicate->ministries()->get() as $ministry) {
                $primary->ministries()->syncWithoutDetaching([
                    $ministry->id => [
                        'role_in_ministry' => $ministry->pivot->role_in_ministry ?? 'Member',
                        'is_primary' => false,
                        'joined_at' => $ministry->pivot->joined_at ?? now()->toDateString(),
                    ],
                ]);
            }
            $duplicate->ministries()->detach();

            // 4. Reassign Appointments, Event Registrations, Sacramental Records, Household Rep
            Appointment::where('parishioner_id', $duplicate->id)->update(['parishioner_id' => $primary->id]);
            EventRegistration::where('parishioner_id', $duplicate->id)->update(['parishioner_id' => $primary->id]);
            SacramentalRecord::where('parishioner_id', $duplicate->id)->update(['parishioner_id' => $primary->id]);
            Household::where('representative_parishioner_id', $duplicate->id)
                ->update(['representative_parishioner_id' => $primary->id]);

            // 5. Re-point any User account referencing the duplicate parishioner (without deleting accounts)
            User::where('parishioner_id', $duplicate->id)->update(['parishioner_id' => $primary->id]);

            // 6. Backfill any blank profile fields on primary from duplicate
            $fillableBackfill = [
                'first_name', 'middle_name', 'last_name', 'name_extension', 'preferred_name',
                'date_of_birth', 'gender', 'civil_status', 'nationality', 'place_of_birth',
                'occupation', 'previous_parish', 'alternative_phone', 'emergency_contact_name',
                'emergency_contact_phone', 'emergency_contact_relationship', 'house_number',
                'street', 'purok_subdivision', 'barangay', 'municipality_city', 'province',
                'region', 'zip_code', 'address', 'household_id', 'household_role',
            ];
            $backfillUpdates = [];
            foreach ($fillableBackfill as $col) {
                if (empty($primary->{$col}) && ! empty($duplicate->{$col})) {
                    $backfillUpdates[$col] = $duplicate->{$col};
                }
            }
            if (! empty($backfillUpdates)) {
                $primary->update($backfillUpdates);
            }

            // 7. Archive duplicate and link merged_into_id (never hard-delete lineage)
            $duplicate->update([
                'is_active' => false,
                'membership_status' => 'Merged',
                'merged_into_id' => $primary->id,
            ]);

            ActivityLog::record(
                'MERGE_PARISHIONER',
                'Parishioners Roster',
                "Merged duplicate parishioner {$duplicate->name} ({$duplicate->member_id}) into {$primary->name} ({$primary->member_id}) by {$actor->name}."
            );

            return $primary->fresh(['household', 'ministries', 'sacramentalRecords']);
        });
    }
}
