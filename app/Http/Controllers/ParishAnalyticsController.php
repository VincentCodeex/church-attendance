<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Announcement;
use App\Models\Appointment;
use App\Models\AttendanceRecord;
use App\Models\Household;
use App\Models\Ministry;
use App\Models\ParishEvent;
use App\Models\Parishioner;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ParishAnalyticsController extends Controller
{
    protected function authorizeAnalytics(Request $request): void
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }
        if (! $user->isAdmin() && ! $user->isStaff() && ! $user->can('view-analytics') && ! $user->can('view-pastoral-reports')) {
            abort(403, 'Unauthorized: Analytics access requires administrative or staff privileges.');
        }
    }

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeAnalytics($request);

        $parishioners = Parishioner::with('ministries')->get();
        $totalParishioners = $parishioners->count();
        $activeParishioners = $parishioners->filter(fn ($p) => $p->is_active && ($p->membership_status ?? 'Active') === 'Active')->count();
        $inactiveParishioners = $totalParishioners - $activeParishioners;
        $verifiedEmails = $parishioners->filter(fn ($p) => $p->email_verification_status === 'verified')->count();

        // By Barangay
        $byBarangay = $parishioners
            ->groupBy(fn ($p) => trim((string) ($p->barangay ?: $p->gkk ?: 'Unassigned')))
            ->map(fn ($group, $label) => ['label' => $label, 'count' => $group->count()])
            ->sortByDesc('count')
            ->values()
            ->all();

        // By Age Group
        $ageGroups = [
            'Children (0-12)' => 0,
            'Youth (13-24)' => 0,
            'Young Adults (25-39)' => 0,
            'Adults (40-59)' => 0,
            'Seniors (60+)' => 0,
            'Unspecified' => 0,
        ];
        foreach ($parishioners as $p) {
            if (! $p->date_of_birth) {
                $ageGroups['Unspecified']++;

                continue;
            }
            $age = Carbon::parse($p->date_of_birth)->age;
            if ($age <= 12) {
                $ageGroups['Children (0-12)']++;
            } elseif ($age <= 24) {
                $ageGroups['Youth (13-24)']++;
            } elseif ($age <= 39) {
                $ageGroups['Young Adults (25-39)']++;
            } elseif ($age <= 59) {
                $ageGroups['Adults (40-59)']++;
            } else {
                $ageGroups['Seniors (60+)']++;
            }
        }
        $byAgeGroup = collect($ageGroups)->map(fn ($c, $l) => ['label' => $l, 'count' => $c])->values()->all();

        // By Gender
        $byGender = $parishioners
            ->groupBy(fn ($p) => trim((string) ($p->gender ?: 'Unspecified')))
            ->map(fn ($group, $label) => ['label' => $label, 'count' => $group->count()])
            ->sortByDesc('count')
            ->values()
            ->all();

        // Ministry Membership Statistics (supports multi-ministry + None)
        $ministryCounts = [];
        $noMinistryCount = 0;
        foreach ($parishioners as $p) {
            $mNames = $p->ministries->pluck('name')->all();
            if (empty($mNames) && ! empty($p->ministry) && strtolower($p->ministry) !== 'none') {
                $mNames = [$p->ministry];
            }
            if (empty($mNames)) {
                $noMinistryCount++;
            } else {
                foreach ($mNames as $mn) {
                    $ministryCounts[$mn] = ($ministryCounts[$mn] ?? 0) + 1;
                }
            }
        }
        arsort($ministryCounts);
        $byMinistry = collect($ministryCounts)->map(fn ($c, $l) => ['label' => $l, 'count' => $c])->values()->all();
        $byMinistry[] = ['label' => 'General Parishioners (No Ministry)', 'count' => $noMinistryCount];

        // Monthly Registration Trends (last 6 months)
        $monthlyTrends = [];
        for ($i = 5; $i >= 0; $i--) {
            $month = Carbon::now('Asia/Manila')->subMonths($i);
            $ym = $month->format('Y-m');
            $count = $parishioners->filter(function ($p) use ($ym) {
                $d = $p->join_date ?? $p->created_at;

                return $d && Carbon::parse($d)->format('Y-m') === $ym;
            })->count();
            $monthlyTrends[] = [
                'month' => $month->format('M Y'),
                'count' => $count,
            ];
        }

        // Household Statistics
        $householdsCount = Household::count();
        $parishionersInHouseholds = $parishioners->whereNotNull('household_id')->count();

        // Appointment Analytics
        $appointments = Appointment::with('appointmentType')->get();
        $appointmentStats = [
            'total' => $appointments->count(),
            'pending' => $appointments->where('status', 'pending')->count(),
            'approved' => $appointments->where('status', 'approved')->count(),
            'rescheduled' => $appointments->where('status', 'rescheduled')->count(),
            'completed' => $appointments->where('status', 'completed')->count(),
            'cancelled' => $appointments->where('status', 'cancelled')->count(),
            'rejected' => $appointments->where('status', 'rejected')->count(),
            'by_category' => $appointments
                ->groupBy(fn ($a) => $a->appointmentType?->name ?? 'Other')
                ->map(fn ($group, $label) => ['label' => $label, 'count' => $group->count()])
                ->sortByDesc('count')
                ->values()
                ->all(),
        ];

        // Events & Attendance Analytics
        $events = ParishEvent::withCount(['registrations' => fn ($q) => $q->where('status', '!=', 'cancelled')])->get();
        $attendances = AttendanceRecord::all();
        $attendanceStats = [
            'total_records' => $attendances->count(),
            'on_time' => $attendances->where('status', 'On-Time')->count(),
            'grace_period' => $attendances->where('status', 'Grace Period')->count(),
            'late' => $attendances->where('status', 'Late')->count(),
            'absent' => $attendances->where('status', 'Absent')->count(),
            'excused' => $attendances->where('status', 'Excused')->count(),
        ];

        return response()->json([
            'status' => 'success',
            'generated_at' => Carbon::now('Asia/Manila')->format('M d, Y h:i A'),
            'parishioners' => [
                'total' => $totalParishioners,
                'active' => $activeParishioners,
                'inactive' => $inactiveParishioners,
                'verified_emails' => $verifiedEmails,
                'with_ministry' => $totalParishioners - $noMinistryCount,
                'without_ministry' => $noMinistryCount,
                'by_barangay' => $byBarangay,
                'by_age_group' => $byAgeGroup,
                'by_gender' => $byGender,
                'by_ministry' => $byMinistry,
                'monthly_trends' => $monthlyTrends,
            ],
            'households' => [
                'total_households' => $householdsCount,
                'parishioners_in_households' => $parishionersInHouseholds,
                'avg_household_size' => $householdsCount > 0 ? round($parishionersInHouseholds / $householdsCount, 1) : 0,
            ],
            'appointments' => $appointmentStats,
            'activities' => [
                'total_events' => $events->count(),
                'upcoming_events' => $events->where('status', 'upcoming')->count(),
                'total_event_participants' => (int) $events->sum('registrations_count'),
                'total_ministries' => Ministry::where('is_active', true)->count(),
                'published_announcements' => Announcement::where('status', 'published')->count(),
                'attendance' => $attendanceStats,
            ],
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $this->authorizeAnalytics($request);

        $parishioners = Parishioner::with(['household', 'ministries'])->orderBy('name')->get();
        ActivityLog::record('EXPORT_ANALYTICS', 'Parish Reports & Analytics', 'Exported integrated parish analytics & parishioner summary to CSV/Excel.');

        return response()->streamDownload(function () use ($parishioners) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'Member ID', 'Full Name', 'Gender', 'Date of Birth', 'Civil Status',
                'Barangay', 'Zone', 'GKK', 'Address', 'Phone', 'Email',
                'Email Verification', 'Membership Status', 'Household', 'Household Role',
                'Ministries', 'Join Date',
            ]);
            foreach ($parishioners as $p) {
                $ministries = $p->ministries->pluck('name')->implode('; ') ?: ($p->ministry ?: 'None');
                fputcsv($out, [
                    $p->member_id,
                    $p->name,
                    $p->gender ?? '',
                    $p->date_of_birth?->format('Y-m-d') ?? '',
                    $p->civil_status ?? '',
                    $p->barangay ?? '',
                    $p->zone ?? '',
                    $p->gkk ?? '',
                    $p->address ?? '',
                    $p->phone ?? '',
                    $p->email ?? '',
                    $p->email_verification_status ?? 'pending',
                    $p->membership_status ?? ($p->is_active ? 'Active' : 'Inactive'),
                    $p->household?->family_name ?? '',
                    $p->household_role ?? '',
                    $ministries,
                    $p->join_date?->format('Y-m-d') ?? '',
                ]);
            }
            fclose($out);
        }, 'parish-comprehensive-report-'.date('Y-m-d').'.csv', ['Content-Type' => 'text/csv']);
    }
}
