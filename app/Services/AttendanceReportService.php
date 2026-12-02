<?php

namespace App\Services;

use App\Models\AttendanceRecord;
use App\Models\MassCelebration;
use App\Models\Parishioner;
use App\Models\ParishSetting;
use Carbon\Carbon;

class AttendanceReportService
{
    protected string $timezone;

    public function __construct()
    {
        $this->timezone = config('app.timezone', 'Asia/Manila');
    }

    /**
     * Get Parish / Church details
     */
    public function getParishInfo(): array
    {
        return [
            'name' => ParishSetting::get('parish_name', config('app.name', 'Our Lady of Fatima Parish')),
            'diocese' => ParishSetting::get('diocese', 'Diocese of Digos'),
            'season' => ParishSetting::get('liturgical_season', 'Ordinary Time'),
            'timezone' => $this->timezone,
        ];
    }

    /**
     * Normalize ministry name variations for consistent grouping
     */
    public function normalizeMinistry(string $ministry): string
    {
        $clean = trim($ministry);
        if (strcasecmp($clean, 'Altar Server') === 0 || strcasecmp($clean, 'Ministry of Altar Servers') === 0) {
            return 'Ministry of Altar Servers';
        }
        if (strcasecmp($clean, 'SocCom') === 0 || strcasecmp($clean, 'SOCOM') === 0) {
            return 'SOCOM';
        }
        if (strcasecmp($clean, 'Lector & Commentator') === 0 || strcasecmp($clean, 'Readers') === 0) {
            return 'Readers / Lectors';
        }
        if (strcasecmp($clean, 'Extraordinary Minister (Lourdes)') === 0 || strcasecmp($clean, 'Lourdes') === 0) {
            return 'Lourdes';
        }
        if (strcasecmp($clean, 'Choir') === 0) {
            return 'Choir';
        }

        return $clean;
    }

    /**
     * Generate Daily Attendance Summary and Report
     */
    public function generateDailyReport(?string $date = null, ?string $ministry = null): array
    {
        $reportDate = $date ? Carbon::parse($date, $this->timezone) : Carbon::today($this->timezone);
        $dateStr = $reportDate->format('Y-m-d');

        // Query active parishioners
        $parishionersQuery = Parishioner::query()->where('is_active', true);
        if ($ministry && strcasecmp($ministry, 'All') !== 0) {
            $parishionersQuery->where(function ($q) use ($ministry) {
                $q->where('ministry', $ministry)
                    ->orWhere('ministry', 'LIKE', "%{$ministry}%");
            });
        }
        $parishioners = $parishionersQuery->get();
        $totalRegistered = $parishioners->count();

        // Masses on this date
        $masses = MassCelebration::with(['slots.assignments.parishioner'])
            ->whereDate('date', $dateStr)
            ->get();

        // Attendance records on this date
        $attendanceQuery = AttendanceRecord::whereDate('date', $dateStr);
        if ($ministry && strcasecmp($ministry, 'All') !== 0) {
            $attendanceQuery->where(function ($q) use ($ministry) {
                $q->where('ministry', $ministry)
                    ->orWhere('ministry', 'LIKE', "%{$ministry}%");
            });
        }
        $attendances = $attendanceQuery->orderBy('created_at', 'asc')->get();

        // Categorize attendance
        $presentRecords = $attendances->whereIn('status', ['On-Time', 'Grace Period', 'Late']);
        $onTimeCount = $attendances->where('status', 'On-Time')->count();
        $graceCount = $attendances->where('status', 'Grace Period')->count();
        $lateCount = $attendances->where('status', 'Late')->count();
        $excusedCount = $attendances->where('status', 'Excused')->count();
        $absentCount = $attendances->where('status', 'Absent')->count();
        $totalPresent = $presentRecords->count();

        // Scheduled ministers across masses
        $scheduledMinisters = collect();
        $incompleteRecords = collect();

        foreach ($masses as $mass) {
            foreach ($mass->slots as $slot) {
                if ($ministry && strcasecmp($ministry, 'All') !== 0 && stripos($slot->ministry, $ministry) === false) {
                    continue;
                }
                foreach ($slot->assignments as $assignment) {
                    $p = $assignment->parishioner;
                    if (! $p) {
                        continue;
                    }

                    $scheduledMinisters->push([
                        'mass_id' => $mass->id,
                        'mass_name' => $mass->name,
                        'mass_time' => $mass->time,
                        'ministry' => $slot->ministry,
                        'parishioner_id' => $p->id,
                        'parishioner_name' => $p->name,
                        'member_id' => $p->member_id,
                    ]);

                    // Check if attendee checked in for this mass
                    $record = $attendances->first(function ($att) use ($p, $mass) {
                        return $att->parishioner_id === $p->id && ($att->mass_id === $mass->id || empty($att->mass_id));
                    });

                    if (! $record || $record->status === 'Absent') {
                        $incompleteRecords->push([
                            'parishioner_name' => $p->name,
                            'member_id' => $p->member_id,
                            'ministry' => $slot->ministry,
                            'mass_name' => "{$mass->name} ({$mass->time})",
                            'status' => $record ? 'Absent' : 'Unrecorded / Missed Duty',
                            'notes' => $record ? ($record->notes ?? 'Absent') : 'Did not check in at Sanctuary Kiosk',
                        ]);
                    }
                }
            }
        }

        $scheduledCount = $scheduledMinisters->count();
        $attendancePercentage = $scheduledCount > 0
            ? round(($totalPresent / $scheduledCount) * 100, 1)
            : ($totalRegistered > 0 ? round(($totalPresent / $totalRegistered) * 100, 1) : 0);

        // Ministry Breakdown
        $ministriesList = $this->getRelevantMinistries($ministry);
        $ministryBreakdown = [];

        foreach ($ministriesList as $minName) {
            $minParishioners = $parishioners->filter(fn ($p) => stripos($p->ministry, $minName) !== false);
            $minAttendances = $attendances->filter(fn ($a) => stripos($a->ministry, $minName) !== false);
            $minPresent = $minAttendances->whereIn('status', ['On-Time', 'Grace Period', 'Late'])->count();
            $minScheduled = $scheduledMinisters->filter(fn ($s) => stripos($s['ministry'], $minName) !== false)->count();

            $minPercentage = $minScheduled > 0
                ? round(($minPresent / $minScheduled) * 100, 1)
                : ($minParishioners->count() > 0 ? round(($minPresent / $minParishioners->count()) * 100, 1) : 0);

            $ministryBreakdown[] = [
                'ministry' => $minName,
                'registered_count' => $minParishioners->count(),
                'scheduled_count' => $minScheduled,
                'present_count' => $minPresent,
                'on_time_count' => $minAttendances->where('status', 'On-Time')->count(),
                'grace_count' => $minAttendances->where('status', 'Grace Period')->count(),
                'late_count' => $minAttendances->where('status', 'Late')->count(),
                'absent_count' => $minAttendances->where('status', 'Absent')->count(),
                'attendance_percentage' => $minPercentage,
            ];
        }

        return [
            'type' => 'daily',
            'parish' => $this->getParishInfo(),
            'period' => [
                'formatted' => $reportDate->isoFormat('dddd, MMMM D, YYYY'),
                'date' => $dateStr,
            ],
            'ministry_scope' => $ministry ?: 'All Ministries',
            'summary' => [
                'total_registered' => $totalRegistered,
                'total_masses' => $masses->count(),
                'scheduled_count' => $scheduledCount,
                'total_present' => $totalPresent,
                'total_records' => $attendances->count(),
                'on_time_count' => $onTimeCount,
                'grace_count' => $graceCount,
                'late_count' => $lateCount,
                'excused_count' => $excusedCount,
                'absent_count' => $absentCount,
                'attendance_percentage' => $attendancePercentage,
                'incomplete_count' => $incompleteRecords->count(),
            ],
            'ministry_breakdown' => $ministryBreakdown,
            'incomplete_records' => $incompleteRecords->values()->all(),
            'recent_attendances' => $attendances->map(function ($a) {
                return [
                    'parishioner_name' => $a->parishioner_name,
                    'member_id' => $a->member_id,
                    'ministry' => $a->ministry,
                    'mass_name' => $a->mass_name,
                    'check_in_time' => $a->check_in_time,
                    'status' => $a->status,
                    'method' => $a->method,
                ];
            })->values()->all(),
            'masses' => $masses->map(function ($m) {
                return [
                    'id' => $m->id,
                    'name' => $m->name,
                    'time' => $m->time,
                    'presider' => $m->presider,
                    'language' => $m->language,
                    'is_completed' => (bool) $m->is_completed,
                ];
            })->values()->all(),
        ];
    }

    /**
     * Generate Weekly Attendance Summary and Report
     */
    public function generateWeeklyReport(?string $startDate = null, ?string $endDate = null, ?string $ministry = null): array
    {
        $now = Carbon::now($this->timezone);
        $start = $startDate ? Carbon::parse($startDate, $this->timezone) : $now->copy()->startOfWeek(Carbon::MONDAY);
        $end = $endDate ? Carbon::parse($endDate, $this->timezone) : $now->copy()->endOfWeek(Carbon::SUNDAY);

        $startStr = $start->format('Y-m-d');
        $endStr = $end->format('Y-m-d');

        // Active Parishioners
        $parishionersQuery = Parishioner::query()->where('is_active', true);
        if ($ministry && strcasecmp($ministry, 'All') !== 0) {
            $parishionersQuery->where(function ($q) use ($ministry) {
                $q->where('ministry', $ministry)
                    ->orWhere('ministry', 'LIKE', "%{$ministry}%");
            });
        }
        $parishioners = $parishionersQuery->get();
        $totalRegistered = $parishioners->count();

        // Masses in week
        $masses = MassCelebration::whereBetween('date', [$startStr, $endStr])->get();

        // Attendances in week
        $attendanceQuery = AttendanceRecord::whereBetween('date', [$startStr, $endStr]);
        if ($ministry && strcasecmp($ministry, 'All') !== 0) {
            $attendanceQuery->where(function ($q) use ($ministry) {
                $q->where('ministry', $ministry)
                    ->orWhere('ministry', 'LIKE', "%{$ministry}%");
            });
        }
        $attendances = $attendanceQuery->get();

        $presentRecords = $attendances->whereIn('status', ['On-Time', 'Grace Period', 'Late']);
        $totalPresent = $presentRecords->count();
        $onTimeCount = $attendances->where('status', 'On-Time')->count();
        $graceCount = $attendances->where('status', 'Grace Period')->count();
        $lateCount = $attendances->where('status', 'Late')->count();
        $absentCount = $attendances->where('status', 'Absent')->count();
        $excusedCount = $attendances->where('status', 'Excused')->count();

        $potentialAttendances = max(1, $totalRegistered * max(1, $masses->count()));
        $attendancePercentage = round(($totalPresent / $potentialAttendances) * 100, 1);

        // Member Frequency Calculation
        $memberFrequency = [];
        foreach ($parishioners as $p) {
            $pAttendances = $attendances->where('parishioner_id', $p->id);
            $presentCount = $pAttendances->whereIn('status', ['On-Time', 'Grace Period', 'Late'])->count();
            $onTime = $pAttendances->where('status', 'On-Time')->count();
            $absent = $pAttendances->where('status', 'Absent')->count();

            $memberFrequency[] = [
                'id' => $p->id,
                'name' => $p->name,
                'member_id' => $p->member_id,
                'ministry' => $p->ministry,
                'zone' => $p->zone,
                'present_count' => $presentCount,
                'on_time_count' => $onTime,
                'absent_count' => $absent,
                'total_records' => $pAttendances->count(),
            ];
        }

        // Sort by present count descending
        usort($memberFrequency, fn ($a, $b) => $b['present_count'] <=> $a['present_count']);

        // Highest and Low Frequency attendees
        $highestAttendance = array_slice($memberFrequency, 0, 5);
        $lowAttendance = array_values(array_filter($memberFrequency, fn ($m) => $m['present_count'] === 0 || $m['absent_count'] > 0));

        // Ministry Comparison
        $ministriesList = $this->getRelevantMinistries($ministry);
        $ministryComparison = [];

        foreach ($ministriesList as $minName) {
            $minParishioners = $parishioners->filter(fn ($p) => stripos($p->ministry, $minName) !== false);
            $minAttendances = $attendances->filter(fn ($a) => stripos($a->ministry, $minName) !== false);
            $minPresent = $minAttendances->whereIn('status', ['On-Time', 'Grace Period', 'Late'])->count();
            $minPotential = max(1, $minParishioners->count() * max(1, $masses->count()));
            $minRate = round(($minPresent / $minPotential) * 100, 1);

            $ministryComparison[] = [
                'ministry' => $minName,
                'members_count' => $minParishioners->count(),
                'total_attendances' => $minPresent,
                'on_time_count' => $minAttendances->where('status', 'On-Time')->count(),
                'late_count' => $minAttendances->where('status', 'Late')->count(),
                'absent_count' => $minAttendances->where('status', 'Absent')->count(),
                'attendance_rate' => $minRate,
            ];
        }

        return [
            'type' => 'weekly',
            'parish' => $this->getParishInfo(),
            'period' => [
                'formatted' => $start->format('M d, Y').' — '.$end->format('M d, Y'),
                'start_date' => $startStr,
                'end_date' => $endStr,
                'week_number' => $start->weekOfYear,
            ],
            'ministry_scope' => $ministry ?: 'All Ministries',
            'summary' => [
                'total_registered' => $totalRegistered,
                'total_masses' => $masses->count(),
                'total_present' => $totalPresent,
                'total_records' => $attendances->count(),
                'on_time_count' => $onTimeCount,
                'grace_count' => $graceCount,
                'late_count' => $lateCount,
                'absent_count' => $absentCount,
                'excused_count' => $excusedCount,
                'attendance_percentage' => $attendancePercentage,
            ],
            'ministry_comparison' => $ministryComparison,
            'highest_attendance' => $highestAttendance,
            'low_attendance' => array_slice($lowAttendance, 0, 10),
            'all_member_frequency' => $memberFrequency,
        ];
    }

    /**
     * Generate Monthly Attendance Summary and Report
     */
    public function generateMonthlyReport(?int $year = null, ?int $month = null, ?string $ministry = null): array
    {
        $now = Carbon::now($this->timezone);
        $targetYear = $year ?: $now->year;
        $targetMonth = $month ?: $now->month;

        $start = Carbon::createFromDate($targetYear, $targetMonth, 1, $this->timezone)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        $startStr = $start->format('Y-m-d');
        $endStr = $end->format('Y-m-d');

        // Active Parishioners
        $parishionersQuery = Parishioner::query()->where('is_active', true);
        if ($ministry && strcasecmp($ministry, 'All') !== 0) {
            $parishionersQuery->where(function ($q) use ($ministry) {
                $q->where('ministry', $ministry)
                    ->orWhere('ministry', 'LIKE', "%{$ministry}%");
            });
        }
        $parishioners = $parishionersQuery->get();
        $totalRegistered = $parishioners->count();

        // Masses in month
        $masses = MassCelebration::whereBetween('date', [$startStr, $endStr])->get();

        // Attendances in month
        $attendanceQuery = AttendanceRecord::whereBetween('date', [$startStr, $endStr]);
        if ($ministry && strcasecmp($ministry, 'All') !== 0) {
            $attendanceQuery->where(function ($q) use ($ministry) {
                $q->where('ministry', $ministry)
                    ->orWhere('ministry', 'LIKE', "%{$ministry}%");
            });
        }
        $attendances = $attendanceQuery->get();

        $presentRecords = $attendances->whereIn('status', ['On-Time', 'Grace Period', 'Late']);
        $totalPresent = $presentRecords->count();
        $onTimeCount = $attendances->where('status', 'On-Time')->count();
        $graceCount = $attendances->where('status', 'Grace Period')->count();
        $lateCount = $attendances->where('status', 'Late')->count();
        $absentCount = $attendances->where('status', 'Absent')->count();
        $excusedCount = $attendances->where('status', 'Excused')->count();

        $potentialAttendances = max(1, $totalRegistered * max(1, $masses->count()));
        $attendancePercentage = round(($totalPresent / $potentialAttendances) * 100, 1);

        // Member frequency
        $memberFrequency = [];
        foreach ($parishioners as $p) {
            $pAttendances = $attendances->where('parishioner_id', $p->id);
            $presentCount = $pAttendances->whereIn('status', ['On-Time', 'Grace Period', 'Late'])->count();
            $onTime = $pAttendances->where('status', 'On-Time')->count();
            $absent = $pAttendances->where('status', 'Absent')->count();

            $memberFrequency[] = [
                'id' => $p->id,
                'name' => $p->name,
                'member_id' => $p->member_id,
                'ministry' => $p->ministry,
                'zone' => $p->zone,
                'present_count' => $presentCount,
                'on_time_count' => $onTime,
                'absent_count' => $absent,
                'total_records' => $pAttendances->count(),
            ];
        }

        usort($memberFrequency, fn ($a, $b) => $b['present_count'] <=> $a['present_count']);

        $highestAttendance = array_slice($memberFrequency, 0, 5);
        $lowAttendance = array_values(array_filter($memberFrequency, fn ($m) => $m['present_count'] <= 1 || $m['absent_count'] > 0));

        // Ministry Performance Summary
        $ministriesList = $this->getRelevantMinistries($ministry);
        $ministryPerformance = [];

        foreach ($ministriesList as $minName) {
            $minParishioners = $parishioners->filter(fn ($p) => stripos($p->ministry, $minName) !== false);
            $minAttendances = $attendances->filter(fn ($a) => stripos($a->ministry, $minName) !== false);
            $minPresent = $minAttendances->whereIn('status', ['On-Time', 'Grace Period', 'Late'])->count();
            $minPotential = max(1, $minParishioners->count() * max(1, $masses->count()));
            $minRate = round(($minPresent / $minPotential) * 100, 1);

            $ministryPerformance[] = [
                'ministry' => $minName,
                'members_count' => $minParishioners->count(),
                'total_attendances' => $minPresent,
                'on_time_count' => $minAttendances->where('status', 'On-Time')->count(),
                'late_count' => $minAttendances->where('status', 'Late')->count(),
                'absent_count' => $minAttendances->where('status', 'Absent')->count(),
                'attendance_rate' => $minRate,
            ];
        }

        // Rank ministries by rate
        usort($ministryPerformance, fn ($a, $b) => $b['attendance_rate'] <=> $a['attendance_rate']);

        return [
            'type' => 'monthly',
            'parish' => $this->getParishInfo(),
            'period' => [
                'formatted' => $start->format('F Y'),
                'year' => $targetYear,
                'month' => $targetMonth,
                'start_date' => $startStr,
                'end_date' => $endStr,
            ],
            'ministry_scope' => $ministry ?: 'All Ministries',
            'summary' => [
                'total_registered' => $totalRegistered,
                'total_masses' => $masses->count(),
                'total_present' => $totalPresent,
                'total_records' => $attendances->count(),
                'on_time_count' => $onTimeCount,
                'grace_count' => $graceCount,
                'late_count' => $lateCount,
                'absent_count' => $absentCount,
                'excused_count' => $excusedCount,
                'attendance_percentage' => $attendancePercentage,
            ],
            'ministry_performance' => $ministryPerformance,
            'highest_attendance' => $highestAttendance,
            'low_attendance' => array_slice($lowAttendance, 0, 15),
            'all_member_frequency' => $memberFrequency,
        ];
    }

    /**
     * Get Upcoming Church Activity Reminders (Masses & assigned duties)
     */
    public function getUpcomingActivities(int $hoursAhead = 72): array
    {
        $now = Carbon::now($this->timezone);
        $future = $now->copy()->addHours($hoursAhead);

        $masses = MassCelebration::with(['slots.assignments.parishioner'])
            ->where('is_completed', false)
            ->whereBetween('date', [$now->format('Y-m-d'), $future->format('Y-m-d')])
            ->orderBy('date', 'asc')
            ->get();

        $reminders = [];

        foreach ($masses as $mass) {
            $assignedMinisters = [];

            foreach ($mass->slots as $slot) {
                foreach ($slot->assignments as $assignment) {
                    $p = $assignment->parishioner;
                    if ($p) {
                        $assignedMinisters[] = [
                            'parishioner_id' => $p->id,
                            'name' => $p->name,
                            'email' => $p->email,
                            'phone' => $p->phone,
                            'ministry' => $slot->ministry,
                        ];
                    }
                }
            }

            $reminders[] = [
                'mass_id' => $mass->id,
                'name' => $mass->name,
                'season' => $mass->season,
                'date' => $mass->date ? $mass->date->format('Y-m-d') : '',
                'date_formatted' => $mass->date ? $mass->date->format('l, F j, Y') : '',
                'time' => $mass->time,
                'presider' => $mass->presider,
                'language' => $mass->language,
                'type_badge' => $mass->type_badge,
                'ministers_count' => count($assignedMinisters),
                'assigned_ministers' => $assignedMinisters,
            ];
        }

        return $reminders;
    }

    /**
     * Helper to list relevant ministries based on existing database values and requirements
     */
    protected function getRelevantMinistries(?string $filter = null): array
    {
        $all = [
            'Altar Server',
            'Lourdes',
            'Choir',
            'Lector & Commentator',
            'SocCom',
            'LML',
            'Usher',
            'Pianist & Organist',
        ];

        // Also check any distinct ministries currently in DB
        $dbMinistries = Parishioner::distinct()->pluck('ministry')->filter()->all();
        $merged = array_unique(array_merge($all, $dbMinistries));

        if ($filter && strcasecmp($filter, 'All') !== 0) {
            return array_values(array_filter($merged, fn ($m) => stripos($m, $filter) !== false));
        }

        return array_values($merged);
    }
}
