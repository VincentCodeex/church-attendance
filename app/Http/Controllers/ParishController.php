<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Admin;
use App\Models\Announcement;
use App\Models\Appointment;
use App\Models\AttendanceRecord;
use App\Models\Gkk;
use App\Models\MassCelebration;
use App\Models\MassMinistrySlot;
use App\Models\MassSlotAssignment;
use App\Models\Ministry;
use App\Models\Notification;
use App\Models\ParishEvent;
use App\Models\Parishioner;
use App\Models\ParishSetting;
use App\Models\User;
use App\Services\EmailDeliverabilityService;
use App\Services\ParishionerDuplicateDetector;
use App\Services\ParishionerVerificationService;
use App\Services\ParishNotificationService;
use App\Services\RoleSynchronizationService;
use App\Support\ParishionerNameFormatter;
use Carbon\Carbon;
use Database\Seeders\ParishDatabaseSeeder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class ParishController extends Controller
{
    /**
     * Auto-conclude any masses whose real-world scheduled date + time has passed
     */
    protected function autoCompleteExpiredMasses($durationMinutes = 0)
    {
        $timezone = config('app.timezone', 'Asia/Manila');
        $now = now($timezone);
        $activeMasses = MassCelebration::where('is_completed', false)->get();
        $updatedAny = false;

        foreach ($activeMasses as $mass) {
            $dateStr = $mass->date ? $mass->date->format('Y-m-d') : null;
            if (! $dateStr || empty($mass->time)) {
                continue;
            }

            try {
                $startCarbon = Carbon::parse("{$dateStr} {$mass->time}", $timezone);
                $endCarbon = $durationMinutes > 0 ? (clone $startCarbon)->addMinutes($durationMinutes) : $startCarbon;

                if ($now->greaterThanOrEqualTo($endCarbon)) {
                    $mass->update([
                        'is_completed' => true,
                        'completed_at' => $endCarbon,
                        'is_active' => false,
                    ]);
                    $this->recordAbsencesForCompletedMass($mass);
                    $updatedAny = true;
                }
            } catch (\Exception $e) {
                // Ignore parsing errors for custom time strings
            }
        }

        return $updatedAny;
    }

    /**
     * Automatically sync absences for all concluded or completed masses for ministers who did not check in
     */
    protected function syncCompletedMassAbsences(): void
    {
        $completedMasses = MassCelebration::with(['slots.assignments'])->where('is_completed', true)->get();
        foreach ($completedMasses as $mass) {
            $this->recordAbsencesForCompletedMass($mass);
        }
    }

    /**
     * Record absence for any assigned parishioner in a completed mass who has no attendance record
     */
    protected function recordAbsencesForCompletedMass(MassCelebration $mass): void
    {
        $mass->loadMissing(['slots.assignments']);
        $existingRecords = AttendanceRecord::where('mass_id', $mass->id)->get();
        $existingParishionerIds = $existingRecords->pluck('parishioner_id')->all();

        foreach ($mass->slots as $slot) {
            foreach ($slot->assignments as $assignment) {
                $pid = $assignment->parishioner_id;
                if (! in_array($pid, $existingParishionerIds, true)) {
                    $p = Parishioner::find($pid);
                    if ($p) {
                        $cleanMassId = preg_replace('/[^a-zA-Z0-9]/', '', $mass->id);
                        $cleanPId = preg_replace('/[^a-zA-Z0-9]/', '', $p->id);
                        $id = 'att-abs-'.substr($cleanMassId, 0, 10).'-'.substr($cleanPId, 0, 10).'-'.rand(100, 999);
                        AttendanceRecord::create([
                            'id' => $id,
                            'parishioner_id' => $p->id,
                            'parishioner_name' => $p->name,
                            'member_id' => $p->member_id,
                            'zone' => $p->zone,
                            'gkk' => $p->gkk ?? '',
                            'ministry' => $slot->ministry,
                            'mass_id' => $mass->id,
                            'mass_name' => $mass->name,
                            'check_in_time' => 'Absent',
                            'date' => $mass->date ? $mass->date->format('Y-m-d') : date('Y-m-d'),
                            'status' => 'Absent',
                            'method' => 'System Auto',
                            'notes' => 'Missed scheduled liturgical duty without attendance verification.',
                        ]);
                        $existingParishionerIds[] = $pid;
                    }
                }
            }
        }
    }

    /**
     * Helper to retrieve and format complete parish system state
     */
    public function getParishState()
    {
        // Automatically move concluded celebrations to history based on real time
        $this->autoCompleteExpiredMasses();
        $this->syncCompletedMassAbsences();
        $admins = Admin::all()->map(function ($admin) {
            return [
                'id' => $admin->id,
                'name' => $admin->name,
                'title' => $admin->title,
                'role' => $admin->role,
                'username' => $admin->username,
                'email' => $admin->email,
                'pin' => '',
                'initials' => $admin->initials,
                'avatarColor' => $admin->avatar_color ?? 'bg-slate-700',
            ];
        });

        $gkks = Gkk::all()->map(function ($g) {
            return [
                'id' => $g->id,
                'zone' => $g->zone,
                'name' => $g->name,
            ];
        });

        $authUser = Auth::user();
        $canViewVerificationToken = $authUser && $authUser->isSuperAdmin();
        $canViewFullDirectory = ! $authUser
            || $authUser->isSuperAdmin()
            || $authUser->can('view-parishioners-database')
            || $authUser->can('view members')
            || $authUser->can('access-kiosk-checkin')
            || $authUser->can('view-pastoral-reports')
            || $authUser->can('view reports');

        $parishionerQuery = Parishioner::with(['household', 'ministries'])
            ->withCount('sacramentalRecords')
            ->whereNull('merged_into_id')
            ->orderByDesc('created_at');
        if ($authUser && ! $canViewFullDirectory) {
            $parishionerQuery->where(function ($q) use ($authUser) {
                if ($authUser->parishioner_id) {
                    $q->where('id', $authUser->parishioner_id);
                }
                if (! empty($authUser->email)) {
                    $q->orWhereRaw('LOWER(email) = ?', [strtolower(trim((string) $authUser->email))]);
                }
            });
        }

        $parishioners = $parishionerQuery->get()->map(function ($p) use ($canViewVerificationToken) {
            return [
                'id' => $p->id,
                'memberId' => $p->member_id,
                'qrToken' => $p->qr_token,
                'name' => $p->name,
                'firstName' => $p->first_name ?? '',
                'middleName' => $p->middle_name ?? '',
                'lastName' => $p->last_name ?? '',
                'nameExtension' => $p->name_extension ?? '',
                'preferredName' => $p->preferred_name ?? '',
                'pin' => '',
                'zone' => $p->zone,
                'gkk' => $p->gkk ?? '',
                'ministry' => $p->ministry ?: 'None',
                'ministries' => $p->ministries->pluck('name')->values()->all(),
                'email' => $p->email ?? '',
                'phone' => $p->phone ?? '',
                'alternativePhone' => $p->alternative_phone ?? '',
                'emergencyContactName' => $p->emergency_contact_name ?? '',
                'emergencyContactPhone' => $p->emergency_contact_phone ?? '',
                'emergencyContactRelationship' => $p->emergency_contact_relationship ?? '',
                'avatarUrl' => $p->avatar_url,
                'dateOfBirth' => $p->date_of_birth ? $p->date_of_birth->format('Y-m-d') : null,
                'age' => $p->age,
                'gender' => $p->gender ?? '',
                'address' => $p->address ?? '',
                'houseNumber' => $p->house_number ?? '',
                'street' => $p->street ?? '',
                'purokSubdivision' => $p->purok_subdivision ?? '',
                'barangay' => $p->barangay ?? '',
                'municipalityCity' => $p->municipality_city ?? '',
                'province' => $p->province ?? '',
                'region' => $p->region ?? '',
                'zipCode' => $p->zip_code ?? '',
                'civilStatus' => $p->civil_status ?? '',
                'nationality' => $p->nationality ?? '',
                'placeOfBirth' => $p->place_of_birth ?? '',
                'occupation' => $p->occupation ?? '',
                'previousParish' => $p->previous_parish ?? '',
                'membershipStatus' => $p->membership_status ?? ($p->is_active ? 'Active' : 'Inactive'),
                'householdId' => $p->household_id,
                'householdName' => $p->household?->family_name,
                'householdRole' => $p->household_role ?? '',
                'sacramentalRecordsCount' => (int) ($p->sacramental_records_count ?? 0),
                'privacyConsentAt' => $p->privacy_consent_at ? $p->privacy_consent_at->format('Y-m-d H:i:s') : null,
                'isActive' => (bool) $p->is_active,
                'joinDate' => $p->join_date ? $p->join_date->format('Y-m-d') : date('Y-m-d'),
                'emailVerifiedAt' => $p->email_verified_at ? $p->email_verified_at->format('Y-m-d H:i:s') : null,
                'emailVerificationStatus' => $p->email_verification_status ?? ($p->email_verified_at ? 'verified' : 'pending'),
                'emailVerificationSentAt' => $p->email_verification_sent_at ? $p->email_verification_sent_at->format('Y-m-d H:i:s') : null,
                'emailDeliveryFailedAt' => $p->email_delivery_failed_at ? $p->email_delivery_failed_at->format('Y-m-d H:i:s') : null,
                'emailDeliveryError' => $p->email_delivery_error,
                'emailVerifiedAddress' => $p->email_verified_address,
                'emailVerificationToken' => $canViewVerificationToken ? $p->email_verification_token : null,
            ];
        });

        $masses = MassCelebration::with(['slots.assignments'])->get()->map(function ($mass) {
            $slots = $mass->slots->map(function ($slot) {
                return [
                    'ministry' => $slot->ministry,
                    'requiredCount' => $slot->required_count,
                    'assignedMemberIds' => $slot->assignments->pluck('parishioner_id')->all(),
                ];
            });

            return [
                'id' => $mass->id,
                'name' => $mass->name,
                'season' => $mass->season,
                'date' => $mass->date ? $mass->date->format('Y-m-d') : date('Y-m-d'),
                'time' => $mass->time,
                'presider' => $mass->presider,
                'language' => $mass->language,
                'typeBadge' => $mass->type_badge,
                'isActive' => (bool) $mass->is_active,
                'isCompleted' => (bool) $mass->is_completed,
                'completedAt' => $mass->completed_at ? $mass->completed_at->format('Y-m-d H:i') : null,
                'slots' => $slots,
            ];
        })->sortBy(function ($m) {
            return strtotime($m['date'].' '.$m['time']);
        })->values();

        $attendanceQuery = AttendanceRecord::orderBy('created_at', 'desc');
        if ($authUser && ! $canViewFullDirectory) {
            $ownPid = $authUser->parishioner_id ?: ($parishioners->first()['id'] ?? null);
            if ($ownPid) {
                $attendanceQuery->where('parishioner_id', $ownPid);
            } else {
                $attendanceQuery->whereRaw('1 = 0');
            }
        }

        $attendances = $attendanceQuery->get()->map(function ($att) {
            return [
                'id' => $att->id,
                'parishionerId' => $att->parishioner_id,
                'parishionerName' => $att->parishioner_name,
                'memberId' => $att->member_id,
                'zone' => $att->zone,
                'ministry' => $att->ministry,
                'massId' => $att->mass_id ?? '',
                'massName' => $att->mass_name,
                'checkInTime' => $att->check_in_time,
                'date' => $att->date ? $att->date->format('Y-m-d') : date('Y-m-d'),
                'status' => $att->status,
                'method' => $att->method,
                'notes' => $att->notes ?? '',
            ];
        });

        $upcomingMasses = $masses->filter(function ($m) {
            return empty($m['isCompleted']);
        })->values();

        $storedActiveId = ParishSetting::get('active_mass_id', '');

        if ($upcomingMasses->isEmpty()) {
            $activeMassId = '';
            ParishSetting::set('active_mass_id', '');
            MassCelebration::where('is_active', true)->update(['is_active' => false]);
        } else {
            $stillActive = $upcomingMasses->firstWhere('id', $storedActiveId);
            if ($stillActive) {
                $activeMassId = $storedActiveId;
            } else {
                $activeMassId = $upcomingMasses->first()['id'];
                ParishSetting::set('active_mass_id', $activeMassId);
                MassCelebration::where('id', '!=', $activeMassId)->update(['is_active' => false]);
                MassCelebration::where('id', $activeMassId)->update(['is_active' => true]);
            }
        }

        $currentAdminId = session('current_admin_id', ParishSetting::get('current_admin_id', $admins->first()['id'] ?? 'admin-1'));
        $liturgicalSeason = ParishSetting::get('liturgical_season', 'Ordinary Time');

        // Resolve authenticated user & permissions
        $currentUser = null;
        $authModel = Auth::user();
        if (! $authModel && session()->has('current_user_id')) {
            $candidate = User::find(session('current_user_id'));
            if ($candidate && $candidate->isActive()) {
                $authModel = $candidate;
            }
        }

        // Initialize role-restricted data
        $roles = collect();
        $permissionsList = collect();
        $rbacUsers = collect();
        $activityLogs = collect();
        $notifications = collect();

        if ($authModel && $authModel->isActive()) {
            $isSuper = $authModel->isSuperAdmin();
            $allPermNames = Permission::all()->pluck('name')->values()->all();
            $userPerms = $isSuper
                ? $allPermNames
                : $authModel->getAllPermissions()->pluck('name')->values()->all();

            $currentUser = [
                'id' => (string) $authModel->id,
                'name' => $authModel->name,
                'email' => $authModel->email,
                'role' => $authModel->role,
                'status' => $authModel->status ?? 'active',
                'pin' => '',
                'parishionerId' => $authModel->parishioner_id,
                'adminId' => $authModel->admin_id,
                'roles' => $authModel->getRoleNames()->values()->all(),
                'permissions' => $userPerms,
                'isSuperAdmin' => $isSuper,
                'isParishPriest' => $authModel->isParishPriest(),
                'canHandleAppointments' => $authModel->canBeAssignedAppointments(),
            ];

            // Only load administrative RBAC matrix and security data for authorized users
            if ($authModel->isSuperAdmin() || $authModel->can('view-roles') || $authModel->can('manage-roles') || $authModel->can('manage-user-access') || $authModel->can('manage users')) {
                $roles = Role::with('permissions')->get()->map(function ($r) {
                    return [
                        'id' => $r->id,
                        'name' => $r->name,
                        'guardName' => $r->guard_name,
                        'isProtected' => in_array($r->name, RoleSynchronizationService::CANONICAL_ROLES, true),
                        'permissions' => $r->permissions->pluck('name')->values()->all(),
                        'usersCount' => User::role($r->name)->count(),
                    ];
                });
            }

            if ($authModel->isSuperAdmin() || $authModel->can('view-permissions') || $authModel->can('manage-permissions')) {
                $permissionsList = Permission::with('roles')->get()->map(function ($p) {
                    return [
                        'id' => $p->id,
                        'name' => $p->name,
                        'guardName' => $p->guard_name,
                        'category' => $p->category ?? 'General',
                        'module' => $p->module ?? 'No module',
                        'roles' => $p->roles->pluck('name')->values()->all(),
                    ];
                });
            }

            if ($authModel->isSuperAdmin() || $authModel->can('manage-user-access') || $authModel->can('manage users')) {
                $rbacUsers = User::with('roles')->orderBy('id')->get()->map(function ($u) {
                    $linkedParishioner = $u->parishioner_id ? Parishioner::find($u->parishioner_id) : null;
                    $linkedAdmin = $u->admin_id ? Admin::find($u->admin_id) : null;

                    return [
                        'id' => (string) $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                        'pin' => '',
                        'role' => $u->role,
                        'status' => $u->status ?? 'active',
                        'roles' => $u->getRoleNames()->values()->all(),
                        'parishionerId' => $u->parishioner_id,
                        'adminId' => $u->admin_id,
                        'memberId' => $linkedParishioner ? $linkedParishioner->member_id : ($linkedAdmin ? $linkedAdmin->username : null),
                        'zone' => $linkedParishioner ? $linkedParishioner->zone : null,
                        'gkk' => $linkedParishioner ? $linkedParishioner->gkk : null,
                        'ministry' => $linkedParishioner ? $linkedParishioner->ministry : null,
                        'title' => $linkedAdmin ? $linkedAdmin->title : null,
                        'isParishPriest' => (bool) $u->is_parish_priest,
                        'canHandleAppointments' => (bool) $u->can_handle_appointments,
                    ];
                });
            }

            if ($authModel->isSuperAdmin() || $authModel->can('view activity logs')) {
                $activityLogs = ActivityLog::latest()->take(150)->get()->map(function ($l) {
                    return [
                        'id' => $l->id,
                        'userName' => $l->user_name,
                        'action' => $l->action,
                        'module' => $l->module,
                        'description' => $l->description,
                        'ipAddress' => $l->ip_address,
                        'timestamp' => $l->created_at ? $l->created_at->format('M d, Y h:i A') : '',
                    ];
                });
            }

            if ($authModel->can('view notifications') || $authModel->isAdmin() || $authModel->isStaff() || $authModel->isMemberPortalUser()) {
                // Strictly isolate user notifications: each user only sees their own notifications or global broadcast announcements
                $notifQuery = Notification::where(function ($q) use ($authModel) {
                    $q->where('user_id', $authModel->id)
                        ->orWhere(function ($bq) {
                            $bq->whereNull('user_id')->whereIn('category', ['announcement', 'event', 'mass_schedule']);
                        });
                })
                    ->latest()
                    ->take(50);

                $notifications = $notifQuery->get()->map(function ($n) {
                    return [
                        'id' => $n->id,
                        'title' => $n->title,
                        'message' => $n->message,
                        'type' => $n->type,
                        'category' => $n->category ?? 'system',
                        'link' => $n->link,
                        'isRead' => (bool) $n->is_read,
                        'read_at' => $n->is_read ? ($n->read_at?->toIso8601String() ?? $n->updated_at?->toIso8601String()) : null,
                        'created_at' => $n->created_at?->toIso8601String(),
                        'timestamp' => $n->created_at ? $n->created_at->diffForHumans() : '',
                    ];
                });
            }
        }

        // System Settings
        $systemSettings = [
            'parishName' => ParishSetting::get('parish_name', 'Our Lady of Fatima Parish'),
            'diocese' => ParishSetting::get('diocese', 'Diocese of Digos'),
            'liturgicalSeason' => $liturgicalSeason,
            'gracePeriodMinutes' => (int) ParishSetting::get('grace_period_minutes', 15),
            'lateThresholdMinutes' => (int) ParishSetting::get('late_threshold_minutes', 30),
            'contactEmail' => ParishSetting::get('contact_email', 'fatimaparish.digos@gmail.com'),
            'contactPhone' => ParishSetting::get('contact_phone', '(082) 553-2419'),
        ];

        // Real-time role-scoped summary metrics for Smart Dashboards
        $dashboardSummary = [
            'pendingAppointments' => 0,
            'myAssignedAppointments' => 0,
            'myOwnAppointments' => 0,
            'upcomingEvents' => 0,
            'activeAnnouncements' => 0,
            'publicBulletins' => 0,
        ];

        if ($authModel && $authModel->isActive()) {
            $dashboardSummary['upcomingEvents'] = ParishEvent::whereIn('status', ['upcoming', 'ongoing'])
                ->whereDate('event_date', '>=', now()->toDateString())
                ->count();
            $dashboardSummary['publicBulletins'] = Announcement::where('is_public', true)
                ->where('publication_type', 'public_bulletin')
                ->currentlyPublished()
                ->count();
            $dashboardSummary['activeAnnouncements'] = Announcement::currentlyPublished()->count();

            if ($authModel->isSuperAdmin() || $authModel->can('manage-appointments') || $authModel->can('approve-appointments')) {
                $dashboardSummary['pendingAppointments'] = Appointment::whereIn('status', ['pending', 'under_review'])->count();
                $dashboardSummary['myAssignedAppointments'] = Appointment::where('assigned_personnel_id', $authModel->id)
                    ->whereIn('status', ['pending', 'under_review', 'approved', 'rescheduled'])
                    ->count();
            }

            $dashboardSummary['myOwnAppointments'] = Appointment::where(function ($q) use ($authModel) {
                $q->where('user_id', $authModel->id);
                if ($authModel->parishioner_id) {
                    $q->orWhere('parishioner_id', $authModel->parishioner_id);
                }
            })->count();
        }

        return [
            'admins' => $admins,
            'gkks' => $gkks,
            'parishioners' => $parishioners,
            'masses' => $masses,
            'attendances' => $attendances,
            'activeMassId' => $activeMassId,
            'currentAdminId' => $currentAdminId,
            'liturgicalSeason' => $liturgicalSeason,
            'currentUser' => $currentUser,
            'roles' => $roles->values()->all(),
            'permissionsList' => $permissionsList->values()->all(),
            'rbacUsers' => $rbacUsers->values()->all(),
            'activityLogs' => $activityLogs->values()->all(),
            'notifications' => $notifications->values()->all(),
            'systemSettings' => $systemSettings,
            'dashboardSummary' => $dashboardSummary,
        ];
    }

    /**
     * Show Parish Login Portal (includes active Public Bulletins with zero private PII)
     */
    public function showLogin(Request $request)
    {
        if (Auth::check()) {
            return redirect()->route('dashboard');
        }

        $state = $this->getParishState();
        $securityNotice = $request->session()->get('security_notice')
            ?? ($request->query('expired') ? 'Your authenticated session has expired due to inactivity. Please log in again to continue.' : null)
            ?? ($request->query('unauthenticated') ? 'Access Denied: Protected routes require an active authenticated session. Please sign in to continue.' : null)
            ?? ($request->query('logged_out') ? 'You have been securely signed out.' : null);

        $publicBulletins = Announcement::query()
            ->where('is_public', true)
            ->where('publication_type', 'public_bulletin')
            ->currentlyPublished()
            ->orderByDesc('is_urgent')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->limit(8)
            ->get()
            ->map(fn (Announcement $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'category' => $a->category,
                'excerpt' => $a->excerpt ?? Str::limit(strip_tags($a->content), 180),
                'content' => $a->content,
                'image_url' => $a->image_path ? asset('storage/'.$a->image_path) : null,
                'attachment_url' => $a->attachment_path ? asset('storage/'.$a->attachment_path) : null,
                'attachment_name' => $a->attachment_name,
                'is_urgent' => (bool) $a->is_urgent,
                'published_at' => $a->published_at?->format('M j, Y') ?? $a->created_at?->format('M j, Y'),
                'expires_at' => $a->expires_at?->format('M j, Y'),
                'author_name' => $a->author_name ?? 'Parish Office',
            ])
            ->values()
            ->all();

        return Inertia::render('auth/parish-login', [
            'initialData' => $state,
            'admins' => $state['admins'],
            'securityNotice' => $securityNotice,
            'publicBulletins' => $publicBulletins,
        ]);
    }

    /**
     * Show Parish Command Dashboard
     * Server-side route dispatcher based on verified role
     */
    public function showDashboard(Request $request)
    {
        $user = Auth::user();
        if (! $user) {
            return redirect()->route('login');
        }

        $this->autoCompleteExpiredMasses(0);
        $state = $this->getParishState();

        // Server-side role dispatcher: resolve verified primary role among the 4 canonical roles
        $role = 'parishioner';
        if ($user->isSuperAdmin()) {
            $role = 'super_admin';
        } elseif ($user->isStaff()) {
            $role = 'staff';
        } elseif ($user->isServant()) {
            $role = 'servant';
        }

        $requestedPortal = (string) $request->query('portal', '');
        $allowedPortals = [
            'dashboard', 'checkin', 'schedules', 'database', 'households',
            'ministries', 'announcements', 'appointments', 'events', 'analytics',
            'reports', 'notifications', 'roles', 'permissions', 'user-access',
            'logs', 'settings', 'automation',
        ];
        $initialPortal = in_array($requestedPortal, $allowedPortals, true) ? $requestedPortal : null;

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'initialState' => $state,
            'dashboardRole' => $role,
            'initialPortal' => $initialPortal,
        ]);
    }

    /**
     * Show Super Admin Dashboard
     */
    public function showSuperAdminDashboard()
    {
        $user = Auth::user();
        abort_if(! $user || ! $user->isSuperAdmin(), 403, 'Access Denied: Super Admin role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'super_admin',
        ]);
    }

    /**
     * Show Super Admin User Management
     */
    public function showSuperAdminUsers()
    {
        $user = Auth::user();
        abort_if(! $user || ! $user->isSuperAdmin(), 403, 'Access Denied: Super Admin role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'super_admin',
            'initialPortal' => 'user-access',
        ]);
    }

    /**
     * Show Super Admin Settings
     */
    public function showSuperAdminSettings()
    {
        $user = Auth::user();
        abort_if(! $user || ! $user->isSuperAdmin(), 403, 'Access Denied: Super Admin role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'super_admin',
            'initialPortal' => 'settings',
        ]);
    }

    /**
     * Show Admin Dashboard
     */
    public function showAdminDashboard()
    {
        $user = Auth::user();
        abort_if(! $user || ! $user->isAdmin(), 403, 'Access Denied: Administrator role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'admin',
        ]);
    }

    /**
     * Show Admin User Management
     */
    public function showAdminUsers()
    {
        $user = Auth::user();
        abort_if(! $user || ! $user->isAdmin(), 403, 'Access Denied: Administrator role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'admin',
            'initialPortal' => 'user-access',
        ]);
    }

    /**
     * Show Staff Dashboard
     */
    public function showStaffDashboard()
    {
        $user = Auth::user();
        abort_if(! $user || ! $user->isStaff(), 403, 'Access Denied: Staff role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'staff',
        ]);
    }

    /**
     * Show Ministry Servant Dashboard
     */
    public function showServantDashboard()
    {
        $user = Auth::user();
        abort_if(! $user || (! $user->isServant() && ! $user->isStaff()), 403, 'Access Denied: Servant or Staff role required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => 'servant',
        ]);
    }

    /**
     * Show Parishioner / Member Dashboard
     */
    public function showParishionerDashboard()
    {
        $user = Auth::user();
        abort_if(! $user, 403, 'Access Denied: Authentication required.');

        $state = $this->getParishState();

        return Inertia::render('parish/admin-dashboard', [
            'initialData' => $state,
            'dashboardRole' => $user->isServant() ? 'servant' : 'parishioner',
        ]);
    }

    /**
     * IDOR Protected: View User
     */
    public function showUser(User $user)
    {
        $this->authorize('view', $user);

        return response()->json([
            'success' => true,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'status' => $user->status ?? 'active',
                'roles' => $user->getRoleNames()->values()->all(),
            ],
        ]);
    }

    /**
     * IDOR Protected: Edit User Form / State
     */
    public function editUser(User $user)
    {
        $this->authorize('update', $user);

        return response()->json([
            'success' => true,
            'message' => "Authorized to edit user #{$user->id}",
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'status' => $user->status ?? 'active',
                'roles' => $user->getRoleNames()->values()->all(),
            ],
        ]);
    }

    /**
     * IDOR Protected: Update User Record
     */
    public function updateUserRecord(Request $request, User $user)
    {
        $this->authorize('update', $user);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'email' => 'sometimes|required|email|max:255|unique:users,email,'.$user->id,
        ]);

        $user->update($validated);

        ActivityLog::record('UPDATE_USER', 'User Management', "Updated profile details for user {$user->name} (#{$user->id})");

        return response()->json([
            'success' => true,
            'message' => 'User profile updated successfully.',
            'user' => $user,
        ]);
    }

    /**
     * Show Public Sanctuary Kiosk
     */
    public function showKiosk()
    {
        $state = $this->getParishState();

        return Inertia::render('parish/public-kiosk', [
            'initialData' => $state,
        ]);
    }

    /**
     * API: Get Current State
     */
    public function apiState()
    {
        return response()->json($this->getParishState());
    }

    /**
     * Check if the authenticated user has any of the specified permissions.
     */
    protected function checkUserPermission(array $requiredPerms): bool
    {
        $user = Auth::user();
        if (! $user && session()->has('current_user_id')) {
            $user = User::find(session('current_user_id'));
        }

        if (! $user || ! $user->isActive()) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        foreach ($requiredPerms as $perm) {
            try {
                if ($user->can($perm) || $user->hasPermissionTo($perm, 'web')) {
                    return true;
                }
            } catch (\Throwable $e) {
                // Continue
            }
        }

        return false;
    }

    /**
     * API: Record Attendance Check-In
     */
    public function apiCheckIn(Request $request)
    {
        $method = $request->input('method', 'Kiosk PIN');
        if ($method === 'Admin Manual') {
            if (! $this->checkUserPermission(['record-manual-attendance', 'create attendance'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'Unauthorized: Your role does not have permission to manually record attendance.',
                ], 403);
            }
        } else {
            if (! $this->checkUserPermission(['record-kiosk-attendance', 'record kiosk attendance', 'access-kiosk-checkin'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'Unauthorized: Your role does not have permission to record kiosk attendance.',
                ], 403);
            }
        }

        $validated = $request->validate([
            'parishionerId' => 'required|string',
            'parishionerName' => 'required|string',
            'memberId' => 'required|string',
            'zone' => 'required|string',
            'gkk' => 'nullable|string',
            'ministry' => 'required|string',
            'massId' => 'nullable|string',
            'massName' => 'required|string',
            'checkInTime' => 'required|string',
            'date' => 'required|string',
            'status' => 'required|string',
            'method' => 'required|string|in:Kiosk PIN,Admin Manual,QR Scan',
        ]);

        // Prevent duplicate check-in for the same person and Mass celebration
        if (! empty($validated['massId'])) {
            $alreadyCheckedIn = AttendanceRecord::where('parishioner_id', $validated['parishionerId'])
                ->where('mass_id', $validated['massId'])
                ->where('status', '!=', 'Absent')
                ->exists();

            if ($alreadyCheckedIn) {
                return response()->json([
                    'success' => false,
                    'duplicate' => true,
                    'message' => "{$validated['parishionerName']} is already checked in for {$validated['massName']}.",
                ], 409);
            }
        }

        $id = 'att-'.time().'-'.rand(100, 999);

        $record = AttendanceRecord::create([
            'id' => $id,
            'parishioner_id' => $validated['parishionerId'],
            'parishioner_name' => $validated['parishionerName'],
            'member_id' => $validated['memberId'],
            'zone' => $validated['zone'],
            'gkk' => $validated['gkk'] ?? '',
            'ministry' => $validated['ministry'],
            'mass_id' => $validated['massId'],
            'mass_name' => $validated['massName'],
            'check_in_time' => $validated['checkInTime'],
            'date' => $validated['date'],
            'status' => $validated['status'],
            'method' => $validated['method'],
        ]);

        ActivityLog::record('CHECK_IN', 'Attendance', "Check-in recorded for {$record->parishioner_name} ({$record->member_id}) - {$record->status} via {$record->method}");

        return response()->json([
            'success' => true,
            'record' => [
                'id' => $record->id,
                'parishionerId' => $record->parishioner_id,
                'parishionerName' => $record->parishioner_name,
                'memberId' => $record->member_id,
                'zone' => $record->zone,
                'gkk' => $record->gkk,
                'ministry' => $record->ministry,
                'massId' => $record->mass_id ?? '',
                'massName' => $record->mass_name,
                'checkInTime' => $record->check_in_time,
                'date' => $record->date ? $record->date->format('Y-m-d') : date('Y-m-d'),
                'status' => $record->status,
                'method' => $record->method,
            ],
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Secure QR Token Attendance Check-In (Opaque non-PII token lookup + duplicate prevention)
     */
    public function apiCheckInByQr(Request $request)
    {
        if (Auth::check() && ! $this->checkUserPermission(['record-kiosk-attendance', 'record kiosk attendance', 'access-kiosk-checkin'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not have permission to record QR attendance.',
            ], 403);
        }

        $validated = $request->validate([
            'qr_token' => 'required|string|max:80',
            'mass_id' => 'nullable|string|max:80',
        ]);

        $token = strtoupper(trim($validated['qr_token']));
        $parishioner = Parishioner::where('qr_token', $token)
            ->where('is_active', true)
            ->whereNull('merged_into_id')
            ->first();

        if (! $parishioner) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or inactive QR pass identifier.',
            ], 404);
        }

        $massId = $validated['mass_id'] ?? ParishSetting::get('active_mass_id', '');
        $mass = $massId ? MassCelebration::find($massId) : MassCelebration::where('is_completed', false)->orderBy('date')->first();

        if (! $mass || $mass->is_completed) {
            return response()->json([
                'success' => false,
                'message' => 'No active Mass celebration is open for QR check-in.',
            ], 422);
        }

        $existing = AttendanceRecord::where('parishioner_id', $parishioner->id)
            ->where('mass_id', $mass->id)
            ->where('status', '!=', 'Absent')
            ->first();

        if ($existing) {
            return response()->json([
                'success' => false,
                'duplicate' => true,
                'message' => "{$parishioner->name} already checked in for {$mass->name} at {$existing->check_in_time}.",
            ], 409);
        }

        $timezone = config('app.timezone', 'Asia/Manila');
        $now = Carbon::now($timezone);
        $graceMinutes = (int) ParishSetting::get('grace_period_minutes', 15);
        $lateMinutes = (int) ParishSetting::get('late_threshold_minutes', 30);

        $status = 'On-Time';
        if ($mass->date && ! empty($mass->time)) {
            try {
                $massStart = Carbon::parse($mass->date->format('Y-m-d').' '.$mass->time, $timezone);
                $diffMins = (int) floor($massStart->diffInMinutes($now, false));
                if ($diffMins >= $lateMinutes) {
                    $status = 'Late';
                } elseif ($diffMins >= $graceMinutes) {
                    $status = 'Grace Period';
                }
            } catch (\Throwable) {
                $status = 'On-Time';
            }
        }

        $record = AttendanceRecord::create([
            'id' => 'att-qr-'.time().'-'.rand(100, 999),
            'parishioner_id' => $parishioner->id,
            'parishioner_name' => $parishioner->name,
            'member_id' => $parishioner->member_id,
            'zone' => $parishioner->zone,
            'gkk' => $parishioner->gkk ?? '',
            'ministry' => $parishioner->ministry ?: 'None',
            'mass_id' => $mass->id,
            'mass_name' => $mass->name,
            'check_in_time' => $now->format('h:i A'),
            'date' => $mass->date ? $mass->date->format('Y-m-d') : $now->toDateString(),
            'status' => $status,
            'method' => 'QR Scan',
        ]);

        ActivityLog::record('CHECK_IN_QR', 'Attendance', "QR Check-in recorded for {$record->parishioner_name} ({$record->member_id}) - {$record->status}");

        return response()->json([
            'success' => true,
            'message' => "{$parishioner->name} checked in ({$status}) via QR Pass.",
            'record' => [
                'id' => $record->id,
                'parishionerId' => $record->parishioner_id,
                'parishionerName' => $record->parishioner_name,
                'memberId' => $record->member_id,
                'zone' => $record->zone,
                'gkk' => $record->gkk,
                'ministry' => $record->ministry,
                'massId' => $record->mass_id ?? '',
                'massName' => $record->mass_name,
                'checkInTime' => $record->check_in_time,
                'date' => $record->date ? $record->date->format('Y-m-d') : $now->toDateString(),
                'status' => $record->status,
                'method' => $record->method,
            ],
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Delete Attendance
     */
    public function apiDeleteAttendance($id)
    {
        $record = AttendanceRecord::findOrFail($id);
        $this->authorize('delete', $record);

        if (! $this->checkUserPermission(['delete-attendance', 'delete attendance'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to delete attendance records.',
            ], 403);
        }

        $name = $record->parishioner_name;
        $record->delete();

        ActivityLog::record('DELETE_ATTENDANCE', 'Attendance', "Deleted attendance record for {$name}");

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Update Attendance (Status, Time)
     */
    public function apiUpdateAttendance(Request $request, $id)
    {
        $record = AttendanceRecord::findOrFail($id);
        $this->authorize('update', $record);

        if (! $this->checkUserPermission(['edit attendance'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to edit attendance records.',
            ], 403);
        }

        $record->update([
            'status' => $request->input('status', $record->status),
            'check_in_time' => $request->input('checkInTime', $record->check_in_time),
        ]);

        ActivityLog::record('EDIT_ATTENDANCE', 'Attendance', "Updated attendance for {$record->parishioner_name} to status '{$record->status}'");

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Excuse Attendance
     */
    public function apiExcuseAttendance(Request $request)
    {
        $this->authorize('excuse', AttendanceRecord::class);

        if (! $this->checkUserPermission(['mark absent excused'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to mark absences as excused.',
            ], 403);
        }

        $parishioner = Parishioner::findOrFail($request->input('parishionerId'));
        $mass = MassCelebration::find($request->input('massId', ParishSetting::get('active_mass_id')));
        $id = 'att-exc-'.time().'-'.rand(100, 999);

        AttendanceRecord::create([
            'id' => $id,
            'parishioner_id' => $parishioner->id,
            'parishioner_name' => $parishioner->name,
            'member_id' => $parishioner->member_id,
            'zone' => $parishioner->zone,
            'gkk' => $parishioner->gkk ?? '',
            'ministry' => $parishioner->ministry,
            'mass_id' => $mass ? $mass->id : null,
            'mass_name' => $mass ? $mass->name : 'Scheduled Mass',
            'check_in_time' => now()->format('h:i A'),
            'status' => 'Excused',
            'method' => 'Admin Manual',
            'notes' => $request->input('reason', 'Excused absence recorded by administration.'),
        ]);

        ActivityLog::record('EXCUSE_ABSENCE', 'Attendance', "Marked absence as Excused for {$parishioner->name} ({$parishioner->ministry})");

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Parishioner or Admin declares absence for an assigned mass duty
     */
    public function apiReportAbsence(Request $request)
    {
        $authUser = Auth::user();
        abort_if(! $authUser, 401, 'Unauthenticated');

        $massId = $request->input('massId') ?? $request->input('mass_id');
        $targetParishionerId = $request->input('parishionerId') ?? $request->input('parishioner_id') ?? $authUser->parishioner_id;
        $reasonInput = $request->input('reason');

        if (! $massId) {
            return response()->json([
                'message' => 'The mass id field is required.',
                'errors' => ['massId' => ['The mass id field is required.']],
            ], 422);
        }

        $mass = MassCelebration::with(['slots.assignments'])->findOrFail($massId);

        // Determine target parishioner
        if (! $targetParishionerId) {
            return response()->json([
                'success' => false,
                'message' => 'No parishioner profile linked to this account.',
            ], 422);
        }

        $this->authorize('reportAbsence', [AttendanceRecord::class, $targetParishionerId]);

        $parishioner = Parishioner::findOrFail($targetParishionerId);

        // Find which slot in this mass the parishioner is assigned to
        $assignedSlot = $mass->slots->first(function ($slot) use ($targetParishionerId) {
            return $slot->assignments->contains('parishioner_id', $targetParishionerId);
        });

        $ministry = $assignedSlot ? $assignedSlot->ministry : $parishioner->ministry;
        $reason = ! empty($reasonInput) ? trim((string) $reasonInput) : 'Parishioner unable to attend scheduled duty.';

        // Check if an attendance record already exists for this mass and parishioner
        $existing = AttendanceRecord::where('mass_id', $mass->id)
            ->where('parishioner_id', $parishioner->id)
            ->first();

        $isSelf = $authUser->parishioner_id === $parishioner->id;
        $method = $isSelf ? 'Parishioner Self-Report' : 'Admin Manual';

        if ($existing) {
            $existing->update([
                'status' => 'Absent',
                'method' => $method,
                'check_in_time' => 'Declared Absent',
                'notes' => $reason,
                'ministry' => $ministry,
            ]);
        } else {
            $cleanMassId = preg_replace('/[^a-zA-Z0-9]/', '', $mass->id);
            $cleanPId = preg_replace('/[^a-zA-Z0-9]/', '', $parishioner->id);
            $id = 'att-abs-'.substr($cleanMassId, 0, 10).'-'.substr($cleanPId, 0, 10).'-'.rand(100, 999);
            AttendanceRecord::create([
                'id' => $id,
                'parishioner_id' => $parishioner->id,
                'parishioner_name' => $parishioner->name,
                'member_id' => $parishioner->member_id,
                'zone' => $parishioner->zone,
                'gkk' => $parishioner->gkk ?? '',
                'ministry' => $ministry,
                'mass_id' => $mass->id,
                'mass_name' => $mass->name,
                'check_in_time' => 'Declared Absent',
                'date' => $mass->date ? $mass->date->format('Y-m-d') : date('Y-m-d'),
                'status' => 'Absent',
                'method' => $method,
                'notes' => $reason,
            ]);
        }

        ActivityLog::record(
            'REPORT_ABSENCE',
            'Attendance',
            "{$parishioner->name} declared absent for {$mass->name} ({$ministry}). Reason: {$reason}"
        );

        Notification::create([
            'title' => 'Assigned Duty Absence Declared',
            'message' => "{$parishioner->name} cannot attend {$mass->name} as {$ministry}. Reason: {$reason}",
            'type' => 'warning',
            'link' => '/schedules',
            'is_read' => false,
        ]);

        return response()->json([
            'success' => true,
            'message' => "Absence recorded for {$mass->name}.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Revoke a previously reported absence (if mass is not concluded yet)
     */
    public function apiRevokeAbsence(Request $request)
    {
        $authUser = Auth::user();
        abort_if(! $authUser, 401, 'Unauthenticated');

        $massId = $request->input('massId') ?? $request->input('mass_id');
        $targetParishionerId = $request->input('parishionerId') ?? $request->input('parishioner_id') ?? $authUser->parishioner_id;

        if (! $massId) {
            return response()->json([
                'message' => 'The mass id field is required.',
                'errors' => ['massId' => ['The mass id field is required.']],
            ], 422);
        }

        if (! $targetParishionerId) {
            return response()->json(['success' => false, 'message' => 'Parishioner ID required.'], 422);
        }

        $this->authorize('revokeAbsence', [AttendanceRecord::class, $targetParishionerId]);

        $mass = MassCelebration::findOrFail($massId);
        if ($mass->is_completed) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot revoke absence for a completed mass celebration.',
            ], 422);
        }

        $record = AttendanceRecord::where('mass_id', $mass->id)
            ->where('parishioner_id', $targetParishionerId)
            ->where('status', 'Absent')
            ->first();

        if ($record) {
            $record->delete();

            $parishioner = Parishioner::find($targetParishionerId);
            $pName = $parishioner ? $parishioner->name : $targetParishionerId;

            ActivityLog::record(
                'REVOKE_ABSENCE',
                'Attendance',
                "{$pName} cancelled absence declaration for {$mass->name} (restored to scheduled duty)"
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Absence declaration cancelled. Duty schedule restored.',
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Add Parishioner
     */
    public function apiStoreParishioner(Request $request)
    {
        $this->authorize('create', Parishioner::class);

        if (! $this->checkUserPermission(['create-parishioner', 'create members'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to register new parish members.',
            ], 403);
        }

        if ($request->has('phone')) {
            $normalizedPhone = ParishionerNameFormatter::normalizePhilippinePhone((string) $request->input('phone'));
            $request->merge(['phone' => $normalizedPhone ?? '']);
        }
        foreach (['alternativePhone', 'alternative_phone', 'emergencyContactPhone', 'emergency_contact_phone'] as $phoneField) {
            if ($request->filled($phoneField)) {
                $request->merge([$phoneField => ParishionerNameFormatter::normalizePhilippinePhone((string) $request->input($phoneField))]);
            }
        }
        if ($request->has('pin')) {
            $cleanedPin = preg_replace('/[^\d]/', '', (string) $request->input('pin'));
            $request->merge(['pin' => $cleanedPin]);
        }
        if ($request->has('email')) {
            $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        }

        // Compose consistent display name from structured name fields when provided
        $firstName = ParishionerNameFormatter::cleanPart($request->input('firstName', $request->input('first_name')));
        $middleName = ParishionerNameFormatter::cleanOptionalPart($request->input('middleName', $request->input('middle_name')));
        $lastName = ParishionerNameFormatter::cleanPart($request->input('lastName', $request->input('last_name')));
        $rawExtension = $request->input('nameExtension', $request->input('name_extension'));
        $customExtension = $request->input('customNameExtension', $request->input('custom_name_extension'));
        $nameExtension = ParishionerNameFormatter::cleanExtension(
            strtolower(trim((string) $rawExtension)) === 'other' ? $customExtension : $rawExtension
        );
        $preferredName = ParishionerNameFormatter::cleanOptionalPart($request->input('preferredName', $request->input('preferred_name')));

        if ($firstName !== '' || $lastName !== '') {
            $computedName = ParishionerNameFormatter::format($firstName, $middleName, $lastName, $nameExtension);
            $request->merge(['name' => $computedName]);
        } elseif ($request->has('name')) {
            $request->merge(['name' => ParishionerNameFormatter::cleanPart((string) $request->input('name'))]);
        }
        if ($request->has('gkk')) {
            $request->merge(['gkk' => trim((string) $request->input('gkk'))]);
        }

        $namePattern = "/^[\p{L}\s'\.\-]+$/u";
        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255', "regex:{$namePattern}"],
            'firstName' => ['nullable', 'string', 'min:1', 'max:120', "regex:{$namePattern}"],
            'first_name' => ['nullable', 'string', 'min:1', 'max:120', "regex:{$namePattern}"],
            'middleName' => ['nullable', 'string', 'max:120', "regex:{$namePattern}"],
            'middle_name' => ['nullable', 'string', 'max:120', "regex:{$namePattern}"],
            'lastName' => ['nullable', 'string', 'min:1', 'max:120', "regex:{$namePattern}"],
            'last_name' => ['nullable', 'string', 'min:1', 'max:120', "regex:{$namePattern}"],
            'nameExtension' => 'nullable|string|max:40',
            'name_extension' => 'nullable|string|max:40',
            'preferredName' => 'nullable|string|max:100',
            'preferred_name' => 'nullable|string|max:100',
            'zone' => 'required|string',
            'gkk' => 'required|string',
            'ministry' => 'nullable|string|max:120',
            'pin' => ['required', 'string', 'regex:/^\d{4}$/'],
            'email' => ['required', 'string', 'email:rfc,dns', 'max:255', 'regex:/^[a-zA-Z0-9._%+-]+@gmail\.com$/i'],
            'phone' => ['required', 'string', 'regex:/^09\d{9}$/'],
            'alternativePhone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'alternative_phone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'emergencyContactName' => 'nullable|string|max:160',
            'emergency_contact_name' => 'nullable|string|max:160',
            'emergencyContactPhone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'emergency_contact_phone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'emergencyContactRelationship' => 'nullable|string|max:80',
            'emergency_contact_relationship' => 'nullable|string|max:80',
            'dateOfBirth' => 'nullable|date|before_or_equal:today',
            'date_of_birth' => 'nullable|date|before_or_equal:today',
            'gender' => 'nullable|string|max:30',
            'address' => 'nullable|string|max:500',
            'houseNumber' => 'nullable|string|max:80',
            'house_number' => 'nullable|string|max:80',
            'street' => 'nullable|string|max:160',
            'purokSubdivision' => 'nullable|string|max:160',
            'purok_subdivision' => 'nullable|string|max:160',
            'barangay' => 'nullable|string|max:120',
            'municipalityCity' => 'nullable|string|max:120',
            'municipality_city' => 'nullable|string|max:120',
            'province' => 'nullable|string|max:120',
            'region' => 'nullable|string|max:120',
            'zipCode' => ['nullable', 'string', 'regex:/^\d{4}$/'],
            'zip_code' => ['nullable', 'string', 'regex:/^\d{4}$/'],
            'civilStatus' => 'nullable|string|max:30',
            'civil_status' => 'nullable|string|max:30',
            'nationality' => 'nullable|string|max:80',
            'placeOfBirth' => 'nullable|string|max:160',
            'place_of_birth' => 'nullable|string|max:160',
            'occupation' => 'nullable|string|max:120',
            'previousParish' => 'nullable|string|max:180',
            'previous_parish' => 'nullable|string|max:180',
            'membershipStatus' => 'nullable|string|in:Active,Inactive,Transferred,Deceased',
            'membership_status' => 'nullable|string|in:Active,Inactive,Transferred,Deceased',
            'householdId' => 'nullable|integer|exists:households,id',
            'household_id' => 'nullable|integer|exists:households,id',
            'householdRole' => 'nullable|string|max:50',
            'household_role' => 'nullable|string|max:50',
            'privacyConsent' => 'nullable|boolean',
        ], [
            'name.required' => 'Full Name is required and cannot be blank.',
            'name.regex' => 'Name may only contain letters, spaces, hyphens, apostrophes, and periods.',
            'zone.required' => 'Pastoral Zone is required and cannot be blank.',
            'gkk.required' => 'GKK Chapel Community is required and cannot be blank.',
            'pin.required' => '4-digit Kiosk PIN is required and cannot be blank.',
            'pin.regex' => 'The Kiosk PIN must be exactly 4 numeric digits.',
            'email.required' => 'Parishioner email address is required and cannot be blank.',
            'email.email' => 'The email address format or domain is invalid.',
            'email.regex' => 'The email must be a valid @gmail.com address for parish account access.',
            'phone.required' => '11-digit mobile phone number is required and cannot be blank.',
            'phone.regex' => 'Enter a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).',
            'zipCode.regex' => 'ZIP code must be 4 numeric digits.',
            'zip_code.regex' => 'ZIP code must be 4 numeric digits.',
            'dateOfBirth.before_or_equal' => 'Date of birth cannot be in the future.',
            'date_of_birth.before_or_equal' => 'Date of birth cannot be in the future.',
        ]);

        // Deep deliverability validation (domain existence, DNS MX, disposable email check, duplicate check)
        $deliverability = app(EmailDeliverabilityService::class)->validateDeliverability($validated['email']);
        if (! $deliverability['valid']) {
            return response()->json([
                'success' => false,
                'message' => $deliverability['reason'] ?? 'Email deliverability check failed.',
                'errors' => [
                    'email' => [$deliverability['reason'] ?? 'Email deliverability check failed.'],
                ],
            ], 422);
        }

        // Generate guaranteed-unique member_id (never collides after deletions)
        $year = date('Y');
        $prefix = "FAT-{$year}-";
        $maxNum = Parishioner::where('member_id', 'like', $prefix.'%')
            ->pluck('member_id')
            ->map(function (string $mid) use ($prefix): int {
                $suffix = substr($mid, strlen($prefix));

                return ctype_digit($suffix) ? (int) $suffix : 0;
            })
            ->max() ?? 0;

        $nextNum = max($maxNum + 1, Parishioner::count() + 1);
        $memberId = $prefix.str_pad((string) $nextNum, 3, '0', STR_PAD_LEFT);
        while (Parishioner::where('member_id', $memberId)->exists()) {
            $nextNum++;
            $memberId = $prefix.str_pad((string) $nextNum, 3, '0', STR_PAD_LEFT);
        }

        $pin = $validated['pin'];
        $id = 'par-'.time().'-'.rand(100, 999);

        $assignedMinistry = trim((string) ($validated['ministry'] ?? ''));
        if ($assignedMinistry === '') {
            $assignedMinistry = 'None';
        }
        $membershipStatus = $validated['membershipStatus'] ?? $validated['membership_status'] ?? 'Active';
        $dob = $validated['dateOfBirth'] ?? $validated['date_of_birth'] ?? null;
        $civilStatus = $validated['civilStatus'] ?? $validated['civil_status'] ?? null;
        $householdId = $validated['householdId'] ?? $validated['household_id'] ?? null;
        $householdRole = $validated['householdRole'] ?? $validated['household_role'] ?? null;

        $addressParts = [
            'house_number' => $validated['houseNumber'] ?? $validated['house_number'] ?? null,
            'street' => $validated['street'] ?? null,
            'purok_subdivision' => $validated['purokSubdivision'] ?? $validated['purok_subdivision'] ?? null,
            'barangay' => $validated['barangay'] ?? null,
            'municipality_city' => $validated['municipalityCity'] ?? $validated['municipality_city'] ?? null,
            'province' => $validated['province'] ?? null,
            'region' => $validated['region'] ?? null,
            'zip_code' => $validated['zipCode'] ?? $validated['zip_code'] ?? null,
            'address' => $validated['address'] ?? null,
        ];
        $formattedAddress = ParishionerNameFormatter::formatAddress($addressParts);

        $parishioner = Parishioner::create([
            'id' => $id,
            'member_id' => $memberId,
            'name' => $validated['name'],
            'first_name' => $firstName !== '' ? $firstName : null,
            'middle_name' => $middleName !== '' ? $middleName : null,
            'last_name' => $lastName !== '' ? $lastName : null,
            'name_extension' => $nameExtension !== '' ? $nameExtension : null,
            'preferred_name' => $preferredName !== '' ? $preferredName : null,
            'pin' => $pin,
            'zone' => $validated['zone'],
            'gkk' => $validated['gkk'],
            'ministry' => $assignedMinistry,
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'alternative_phone' => $validated['alternativePhone'] ?? $validated['alternative_phone'] ?? null,
            'emergency_contact_name' => $validated['emergencyContactName'] ?? $validated['emergency_contact_name'] ?? null,
            'emergency_contact_phone' => $validated['emergencyContactPhone'] ?? $validated['emergency_contact_phone'] ?? null,
            'emergency_contact_relationship' => $validated['emergencyContactRelationship'] ?? $validated['emergency_contact_relationship'] ?? null,
            'date_of_birth' => $dob,
            'gender' => $validated['gender'] ?? null,
            'address' => $formattedAddress,
            'house_number' => $addressParts['house_number'],
            'street' => $addressParts['street'],
            'purok_subdivision' => $addressParts['purok_subdivision'],
            'barangay' => $validated['barangay'] ?? null,
            'municipality_city' => $addressParts['municipality_city'],
            'province' => $addressParts['province'],
            'region' => $addressParts['region'],
            'zip_code' => $addressParts['zip_code'],
            'civil_status' => $civilStatus,
            'nationality' => $validated['nationality'] ?? null,
            'place_of_birth' => $validated['placeOfBirth'] ?? $validated['place_of_birth'] ?? null,
            'occupation' => $validated['occupation'] ?? null,
            'previous_parish' => $validated['previousParish'] ?? $validated['previous_parish'] ?? null,
            'membership_status' => $membershipStatus,
            'household_id' => $householdId,
            'household_role' => $householdRole,
            'privacy_consent_at' => ! empty($validated['privacyConsent']) ? now() : null,
            'is_active' => $membershipStatus === 'Active',
            'join_date' => date('Y-m-d'),
            'email_verification_status' => 'pending',
            'email_verified_at' => null,
            'email_verified_address' => null,
        ]);

        if (strtolower($assignedMinistry) !== 'none') {
            $ministryModel = Ministry::firstOrCreate(
                ['slug' => Str::slug($assignedMinistry)],
                ['name' => $assignedMinistry, 'is_active' => true]
            );
            $parishioner->ministries()->syncWithoutDetaching([
                $ministryModel->id => [
                    'role_in_ministry' => 'Member',
                    'is_primary' => true,
                    'joined_at' => date('Y-m-d'),
                ],
            ]);
        }

        $userEmail = $validated['email'];
        $hasMinistry = strtolower($assignedMinistry) !== 'none';
        $initialSlug = $hasMinistry ? 'servant' : 'parishioner';
        $pUser = User::updateOrCreate(
            ['email' => $userEmail],
            [
                'name' => $parishioner->name,
                'password' => Hash::make($pin),
                'pin' => $pin,
                'role' => $initialSlug,
                'parishioner_id' => $parishioner->id,
                'email_verified_at' => null,
            ]
        );
        app(RoleSynchronizationService::class)->syncUserRole($pUser, 'parishioner_registration');

        // Execute real SMTP delivery of the verification link
        $verificationResult = app(ParishionerVerificationService::class)->sendVerificationEmail($parishioner);

        $freshParishioner = $parishioner->fresh();

        ActivityLog::record(
            'CREATE_MEMBER',
            'Parishioners Roster',
            "Registered new parish member {$parishioner->name} ({$parishioner->member_id}) - Email verification: {$freshParishioner->email_verification_status}"
        );

        // Notify Staff & Super Admin of new parishioner registration
        app(ParishNotificationService::class)->notifyRoles(
            roles: ['Super Admin', 'Staff'],
            title: "New Parishioner Registered: {$parishioner->name}",
            message: "{$parishioner->name} ({$parishioner->member_id}) registered under {$parishioner->zone} ({$parishioner->gkk}).",
            category: 'parishioner',
            type: 'info',
            link: '/dashboard',
            dedupePrefix: "par-new:{$parishioner->id}",
            excludeUserId: Auth::id(),
        );

        return response()->json([
            'success' => true,
            'verification_status' => $freshParishioner->email_verification_status,
            'verification_message' => $verificationResult['message'],
            'parishioner' => [
                'id' => $freshParishioner->id,
                'memberId' => $freshParishioner->member_id,
                'qrToken' => $freshParishioner->qr_token,
                'name' => $freshParishioner->name,
                'firstName' => $freshParishioner->first_name ?? '',
                'middleName' => $freshParishioner->middle_name ?? '',
                'lastName' => $freshParishioner->last_name ?? '',
                'nameExtension' => $freshParishioner->name_extension ?? '',
                'preferredName' => $freshParishioner->preferred_name ?? '',
                'age' => $freshParishioner->age,
                'pin' => $freshParishioner->pin,
                'zone' => $freshParishioner->zone,
                'gkk' => $freshParishioner->gkk ?? '',
                'ministry' => $freshParishioner->ministry,
                'email' => $freshParishioner->email ?? '',
                'phone' => $freshParishioner->phone ?? '',
                'dateOfBirth' => $freshParishioner->date_of_birth?->format('Y-m-d'),
                'gender' => $freshParishioner->gender,
                'address' => $freshParishioner->address,
                'barangay' => $freshParishioner->barangay,
                'civilStatus' => $freshParishioner->civil_status,
                'membershipStatus' => $freshParishioner->membership_status ?? 'Active',
                'householdId' => $freshParishioner->household_id,
                'householdRole' => $freshParishioner->household_role,
                'privacyConsentAt' => $freshParishioner->privacy_consent_at?->toIso8601String(),
                'isActive' => (bool) $freshParishioner->is_active,
                'joinDate' => date('Y-m-d'),
                'emailVerifiedAt' => $freshParishioner->email_verified_at?->format('Y-m-d H:i:s'),
                'emailVerificationStatus' => $freshParishioner->email_verification_status,
                'emailVerificationSentAt' => $freshParishioner->email_verification_sent_at?->format('Y-m-d H:i:s'),
                'emailDeliveryFailedAt' => $freshParishioner->email_delivery_failed_at?->format('Y-m-d H:i:s'),
                'emailDeliveryError' => $freshParishioner->email_delivery_error,
                'emailVerifiedAddress' => $freshParishioner->email_verified_address,
                'emailVerificationToken' => $freshParishioner->email_verification_token,
            ],
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Update Parishioner
     */
    public function apiUpdateParishioner(Request $request, $id)
    {
        $parishioner = Parishioner::findOrFail($id);
        $this->authorize('update', $parishioner);

        if (! $this->checkUserPermission(['edit-parishioner', 'edit members'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to edit parish members.',
            ], 403);
        }

        $newEmail = $request->has('email') ? strtolower(trim((string) $request->input('email'))) : null;
        $emailChanged = $newEmail && $newEmail !== strtolower(trim((string) $parishioner->email));

        if ($emailChanged) {
            $deliverability = app(EmailDeliverabilityService::class)->validateDeliverability($newEmail, $parishioner->id);
            if (! $deliverability['valid']) {
                return response()->json([
                    'success' => false,
                    'message' => $deliverability['reason'] ?? 'Invalid email address.',
                    'errors' => [
                        'email' => [$deliverability['reason'] ?? 'Invalid email address.'],
                    ],
                ], 422);
            }
        }

        $membershipStatus = $request->input('membershipStatus', $request->input('membership_status', $parishioner->membership_status ?? 'Active'));
        $newMinistry = $request->has('ministry')
            ? (trim((string) $request->input('ministry')) ?: 'None')
            : $parishioner->ministry;

        $uFirst = $request->has('firstName') || $request->has('first_name')
            ? ParishionerNameFormatter::cleanPart($request->input('firstName', $request->input('first_name')))
            : ($parishioner->first_name ?? '');
        $uMiddle = $request->has('middleName') || $request->has('middle_name')
            ? ParishionerNameFormatter::cleanOptionalPart($request->input('middleName', $request->input('middle_name')))
            : ($parishioner->middle_name ?? '');
        $uLast = $request->has('lastName') || $request->has('last_name')
            ? ParishionerNameFormatter::cleanPart($request->input('lastName', $request->input('last_name')))
            : ($parishioner->last_name ?? '');
        $uExtRaw = $request->has('nameExtension') || $request->has('name_extension')
            ? $request->input('nameExtension', $request->input('name_extension'))
            : $parishioner->name_extension;
        $uExtCustom = $request->input('customNameExtension', $request->input('custom_name_extension'));
        $uExt = ParishionerNameFormatter::cleanExtension(
            strtolower(trim((string) $uExtRaw)) === 'other' ? $uExtCustom : $uExtRaw
        );
        $uPreferred = $request->has('preferredName') || $request->has('preferred_name')
            ? ParishionerNameFormatter::cleanOptionalPart($request->input('preferredName', $request->input('preferred_name')))
            : ($parishioner->preferred_name ?? '');

        $computedDisplayName = ($uFirst !== '' && $uLast !== '')
            ? ParishionerNameFormatter::format($uFirst, $uMiddle, $uLast, $uExt)
            : ($request->filled('name') ? ParishionerNameFormatter::cleanPart((string) $request->input('name')) : $parishioner->name);

        $normalizedPhone = $request->filled('phone')
            ? (ParishionerNameFormatter::normalizePhilippinePhone((string) $request->input('phone')) ?? $parishioner->phone)
            : $parishioner->phone;

        $addressParts = [
            'house_number' => $request->has('houseNumber') || $request->has('house_number')
                ? ($request->input('houseNumber', $request->input('house_number')) ?: null)
                : $parishioner->house_number,
            'street' => $request->has('street') ? ($request->input('street') ?: null) : $parishioner->street,
            'purok_subdivision' => $request->has('purokSubdivision') || $request->has('purok_subdivision')
                ? ($request->input('purokSubdivision', $request->input('purok_subdivision')) ?: null)
                : $parishioner->purok_subdivision,
            'barangay' => $request->has('barangay') ? ($request->input('barangay') ?: null) : $parishioner->barangay,
            'municipality_city' => $request->has('municipalityCity') || $request->has('municipality_city')
                ? ($request->input('municipalityCity', $request->input('municipality_city')) ?: null)
                : $parishioner->municipality_city,
            'province' => $request->has('province') ? ($request->input('province') ?: null) : $parishioner->province,
            'region' => $request->has('region') ? ($request->input('region') ?: null) : $parishioner->region,
            'zip_code' => $request->has('zipCode') || $request->has('zip_code')
                ? ($request->input('zipCode', $request->input('zip_code')) ?: null)
                : $parishioner->zip_code,
            'address' => $request->has('address') ? ($request->input('address') ?: null) : $parishioner->address,
        ];

        $parishioner->update([
            'name' => $computedDisplayName,
            'first_name' => $uFirst !== '' ? $uFirst : null,
            'middle_name' => $uMiddle !== '' ? $uMiddle : null,
            'last_name' => $uLast !== '' ? $uLast : null,
            'name_extension' => $uExt !== '' ? $uExt : null,
            'preferred_name' => $uPreferred !== '' ? $uPreferred : null,
            'zone' => $request->filled('zone') ? $request->input('zone') : $parishioner->zone,
            'gkk' => $request->filled('gkk') ? $request->input('gkk') : $parishioner->gkk,
            'ministry' => $newMinistry,
            'pin' => $request->filled('pin') ? $request->input('pin') : $parishioner->pin,
            'phone' => $normalizedPhone,
            'alternative_phone' => $request->has('alternativePhone') || $request->has('alternative_phone')
                ? ParishionerNameFormatter::normalizePhilippinePhone($request->input('alternativePhone', $request->input('alternative_phone')))
                : $parishioner->alternative_phone,
            'emergency_contact_name' => $request->has('emergencyContactName') || $request->has('emergency_contact_name')
                ? ($request->input('emergencyContactName', $request->input('emergency_contact_name')) ?: null)
                : $parishioner->emergency_contact_name,
            'emergency_contact_phone' => $request->has('emergencyContactPhone') || $request->has('emergency_contact_phone')
                ? ParishionerNameFormatter::normalizePhilippinePhone($request->input('emergencyContactPhone', $request->input('emergency_contact_phone')))
                : $parishioner->emergency_contact_phone,
            'emergency_contact_relationship' => $request->has('emergencyContactRelationship') || $request->has('emergency_contact_relationship')
                ? ($request->input('emergencyContactRelationship', $request->input('emergency_contact_relationship')) ?: null)
                : $parishioner->emergency_contact_relationship,
            'date_of_birth' => $request->has('dateOfBirth') || $request->has('date_of_birth')
                ? ($request->input('dateOfBirth', $request->input('date_of_birth')) ?: null)
                : $parishioner->date_of_birth,
            'gender' => $request->has('gender') ? ($request->input('gender') ?: null) : $parishioner->gender,
            'address' => ParishionerNameFormatter::formatAddress($addressParts),
            'house_number' => $addressParts['house_number'],
            'street' => $addressParts['street'],
            'purok_subdivision' => $addressParts['purok_subdivision'],
            'barangay' => $addressParts['barangay'],
            'municipality_city' => $addressParts['municipality_city'],
            'province' => $addressParts['province'],
            'region' => $addressParts['region'],
            'zip_code' => $addressParts['zip_code'],
            'civil_status' => $request->has('civilStatus') || $request->has('civil_status')
                ? ($request->input('civilStatus', $request->input('civil_status')) ?: null)
                : $parishioner->civil_status,
            'nationality' => $request->has('nationality') ? ($request->input('nationality') ?: null) : $parishioner->nationality,
            'place_of_birth' => $request->has('placeOfBirth') || $request->has('place_of_birth')
                ? ($request->input('placeOfBirth', $request->input('place_of_birth')) ?: null)
                : $parishioner->place_of_birth,
            'occupation' => $request->has('occupation') ? ($request->input('occupation') ?: null) : $parishioner->occupation,
            'previous_parish' => $request->has('previousParish') || $request->has('previous_parish')
                ? ($request->input('previousParish', $request->input('previous_parish')) ?: null)
                : $parishioner->previous_parish,
            'membership_status' => $membershipStatus,
            'household_id' => $request->has('householdId') || $request->has('household_id')
                ? ($request->input('householdId', $request->input('household_id')) ?: null)
                : $parishioner->household_id,
            'household_role' => $request->has('householdRole') || $request->has('household_role')
                ? ($request->input('householdRole', $request->input('household_role')) ?: null)
                : $parishioner->household_role,
            'is_active' => $request->has('isActive') ? (bool) $request->input('isActive') : ($membershipStatus === 'Active'),
        ]);

        if ($emailChanged) {
            app(ParishionerVerificationService::class)->correctEmail($parishioner, $newEmail);
        }

        $user = User::where('parishioner_id', $id)->first();
        if ($user) {
            $userUpdates = ['name' => $parishioner->name];
            if ($emailChanged) {
                $userUpdates['email'] = $newEmail;
                $userUpdates['email_verified_at'] = null;
            }
            if (! empty($parishioner->pin)) {
                $userUpdates['pin'] = $parishioner->pin;
                $userUpdates['password'] = Hash::make($parishioner->pin);
            }
            $user->update($userUpdates);
            app(RoleSynchronizationService::class)->syncUserRole($user, 'parishioner_profile_updated');
        }

        ActivityLog::record('EDIT_MEMBER', 'Parishioners Roster', "Updated details for member {$parishioner->name} ({$parishioner->member_id})");

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Intelligent Duplicate Parishioner Detection (Review before creating or editing)
     */
    public function apiCheckDuplicates(Request $request)
    {
        if (! $this->checkUserPermission(['create-parishioner', 'create members', 'edit-parishioner', 'edit members'])) {
            return response()->json(['success' => false, 'message' => 'Unauthorized.'], 403);
        }

        $matches = app(ParishionerDuplicateDetector::class)->findPotentialDuplicates(
            $request->all(),
            $request->input('excludeId')
        );

        return response()->json([
            'success' => true,
            'has_duplicates' => ! empty($matches),
            'matches' => $matches,
        ]);
    }

    /**
     * API: Authorized Safe Merge of Duplicate Parishioner Records
     */
    public function apiMergeParishioners(Request $request)
    {
        if (! $this->checkUserPermission(['delete-parishioner', 'delete members', 'edit-parishioner', 'edit members'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only authorized administrators/staff can merge parishioner records.',
            ], 403);
        }

        $validated = $request->validate([
            'primary_id' => 'required|string|exists:parishioners,id',
            'duplicate_id' => 'required|string|exists:parishioners,id|different:primary_id',
        ]);

        $primary = Parishioner::findOrFail($validated['primary_id']);
        $duplicate = Parishioner::findOrFail($validated['duplicate_id']);

        if ($duplicate->merged_into_id) {
            return response()->json([
                'success' => false,
                'message' => 'This duplicate record has already been merged.',
            ], 422);
        }

        app(ParishionerDuplicateDetector::class)->mergeRecords($primary, $duplicate, $request->user());

        return response()->json([
            'success' => true,
            'message' => "Merged {$duplicate->name} ({$duplicate->member_id}) into {$primary->name} ({$primary->member_id}) while preserving all historical records.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Parishioner Self-Service Update Own Permitted Personal Info (RA 10173 compliant)
     */
    public function apiUpdateOwnProfile(Request $request)
    {
        $user = $request->user();
        if (! $user) {
            abort(401, 'Unauthenticated');
        }

        $parishioner = Parishioner::query()
            ->when($user->parishioner_id, fn ($q) => $q->where('id', $user->parishioner_id))
            ->orWhere('email', strtolower(trim((string) $user->email)))
            ->first();

        if (! $parishioner) {
            return response()->json(['success' => false, 'message' => 'No linked parishioner profile found.'], 404);
        }

        foreach (['phone', 'alternativePhone', 'emergencyContactPhone'] as $phoneField) {
            if ($request->filled($phoneField)) {
                $request->merge([$phoneField => ParishionerNameFormatter::normalizePhilippinePhone((string) $request->input($phoneField))]);
            }
        }

        $validated = $request->validate([
            'preferredName' => 'nullable|string|max:100',
            'phone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'alternativePhone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'emergencyContactName' => 'nullable|string|max:160',
            'emergencyContactPhone' => ['nullable', 'string', 'regex:/^09\d{9}$/'],
            'emergencyContactRelationship' => 'nullable|string|max:80',
            'dateOfBirth' => 'nullable|date|before_or_equal:today',
            'gender' => 'nullable|string|max:30',
            'nationality' => 'nullable|string|max:80',
            'placeOfBirth' => 'nullable|string|max:160',
            'occupation' => 'nullable|string|max:120',
            'address' => 'nullable|string|max:500',
            'houseNumber' => 'nullable|string|max:80',
            'street' => 'nullable|string|max:160',
            'purokSubdivision' => 'nullable|string|max:160',
            'barangay' => 'nullable|string|max:120',
            'municipalityCity' => 'nullable|string|max:120',
            'province' => 'nullable|string|max:120',
            'region' => 'nullable|string|max:120',
            'zipCode' => ['nullable', 'string', 'regex:/^\d{4}$/'],
            'civilStatus' => 'nullable|string|max:30',
            'privacyConsent' => 'nullable|boolean',
        ]);

        $addrParts = [
            'house_number' => array_key_exists('houseNumber', $validated) ? ($validated['houseNumber'] ?: null) : $parishioner->house_number,
            'street' => array_key_exists('street', $validated) ? ($validated['street'] ?: null) : $parishioner->street,
            'purok_subdivision' => array_key_exists('purokSubdivision', $validated) ? ($validated['purokSubdivision'] ?: null) : $parishioner->purok_subdivision,
            'barangay' => array_key_exists('barangay', $validated) ? ($validated['barangay'] ?: null) : $parishioner->barangay,
            'municipality_city' => array_key_exists('municipalityCity', $validated) ? ($validated['municipalityCity'] ?: null) : $parishioner->municipality_city,
            'province' => array_key_exists('province', $validated) ? ($validated['province'] ?: null) : $parishioner->province,
            'region' => array_key_exists('region', $validated) ? ($validated['region'] ?: null) : $parishioner->region,
            'zip_code' => array_key_exists('zipCode', $validated) ? ($validated['zipCode'] ?: null) : $parishioner->zip_code,
            'address' => array_key_exists('address', $validated) ? ($validated['address'] ?: null) : $parishioner->address,
        ];

        $parishioner->update([
            'preferred_name' => array_key_exists('preferredName', $validated) ? (ParishionerNameFormatter::cleanOptionalPart($validated['preferredName']) ?: null) : $parishioner->preferred_name,
            'phone' => ! empty($validated['phone']) ? $validated['phone'] : $parishioner->phone,
            'alternative_phone' => array_key_exists('alternativePhone', $validated) ? ($validated['alternativePhone'] ?: null) : $parishioner->alternative_phone,
            'emergency_contact_name' => array_key_exists('emergencyContactName', $validated) ? ($validated['emergencyContactName'] ?: null) : $parishioner->emergency_contact_name,
            'emergency_contact_phone' => array_key_exists('emergencyContactPhone', $validated) ? ($validated['emergencyContactPhone'] ?: null) : $parishioner->emergency_contact_phone,
            'emergency_contact_relationship' => array_key_exists('emergencyContactRelationship', $validated) ? ($validated['emergencyContactRelationship'] ?: null) : $parishioner->emergency_contact_relationship,
            'date_of_birth' => array_key_exists('dateOfBirth', $validated) ? ($validated['dateOfBirth'] ?: null) : $parishioner->date_of_birth,
            'gender' => array_key_exists('gender', $validated) ? ($validated['gender'] ?: null) : $parishioner->gender,
            'nationality' => array_key_exists('nationality', $validated) ? ($validated['nationality'] ?: null) : $parishioner->nationality,
            'place_of_birth' => array_key_exists('placeOfBirth', $validated) ? ($validated['placeOfBirth'] ?: null) : $parishioner->place_of_birth,
            'occupation' => array_key_exists('occupation', $validated) ? ($validated['occupation'] ?: null) : $parishioner->occupation,
            'address' => ParishionerNameFormatter::formatAddress($addrParts),
            'house_number' => $addrParts['house_number'],
            'street' => $addrParts['street'],
            'purok_subdivision' => $addrParts['purok_subdivision'],
            'barangay' => $addrParts['barangay'],
            'municipality_city' => $addrParts['municipality_city'],
            'province' => $addrParts['province'],
            'region' => $addrParts['region'],
            'zip_code' => $addrParts['zip_code'],
            'civil_status' => array_key_exists('civilStatus', $validated) ? ($validated['civilStatus'] ?: null) : $parishioner->civil_status,
            'privacy_consent_at' => ! empty($validated['privacyConsent']) ? ($parishioner->privacy_consent_at ?? now()) : $parishioner->privacy_consent_at,
        ]);

        ActivityLog::record('UPDATE_OWN_PROFILE', 'Parishioner Self-Service', "Parishioner {$parishioner->name} updated personal profile information.");

        return response()->json([
            'success' => true,
            'message' => 'Your personal profile has been updated.',
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Export Parishioners Directory to CSV/Excel
     */
    public function apiExportParishionersCsv(Request $request)
    {
        if (! $this->checkUserPermission(['view-parishioners-database', 'view members', 'export-reports'])) {
            abort(403, 'Unauthorized');
        }

        $parishioners = Parishioner::with(['household', 'ministries'])->orderBy('name')->get();
        ActivityLog::record('EXPORT_PARISHIONERS', 'Parishioners Roster', 'Exported parishioner directory CSV.');

        return response()->streamDownload(function () use ($parishioners) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Member ID', 'Full Name', 'Date of Birth', 'Gender', 'Civil Status', 'Barangay', 'Zone', 'GKK', 'Address', 'Phone', 'Email', 'Ministry', 'Membership Status', 'Household', 'Join Date']);
            foreach ($parishioners as $p) {
                fputcsv($out, [
                    $p->member_id,
                    $p->name,
                    $p->date_of_birth?->format('Y-m-d') ?? '',
                    $p->gender ?? '',
                    $p->civil_status ?? '',
                    $p->barangay ?? '',
                    $p->zone ?? '',
                    $p->gkk ?? '',
                    $p->address ?? '',
                    $p->phone ?? '',
                    $p->email ?? '',
                    $p->ministry ?: 'None',
                    $p->membership_status ?? ($p->is_active ? 'Active' : 'Inactive'),
                    $p->household?->family_name ?? '',
                    $p->join_date?->format('Y-m-d') ?? '',
                ]);
            }
            fclose($out);
        }, 'parishioners-directory-'.date('Y-m-d').'.csv', ['Content-Type' => 'text/csv']);
    }

    /**
     * API: Bulk Import Parishioners from CSV (skips duplicate emails)
     */
    public function apiImportParishionersCsv(Request $request)
    {
        if (! $this->checkUserPermission(['create-parishioner', 'create members'])) {
            abort(403, 'Unauthorized');
        }

        $request->validate([
            'file' => 'required|file|mimes:csv,txt|max:5120',
        ]);

        $handle = fopen($request->file('file')->getRealPath(), 'r');
        $header = fgetcsv($handle);
        if (! $header) {
            fclose($handle);

            return response()->json(['success' => false, 'message' => 'CSV file is empty.'], 422);
        }

        $normalizedHeader = array_map(fn ($h) => strtolower(trim((string) $h)), $header);
        $imported = 0;
        $skipped = 0;
        $year = date('Y');
        $prefix = "FAT-{$year}-";

        while (($row = fgetcsv($handle)) !== false) {
            if (count($row) < 2) {
                continue;
            }
            $data = [];
            foreach ($normalizedHeader as $idx => $col) {
                $data[$col] = trim((string) ($row[$idx] ?? ''));
            }

            $name = $data['full name'] ?? $data['name'] ?? '';
            $email = strtolower($data['email'] ?? '');
            if ($name === '' || ($email !== '' && Parishioner::whereRaw('LOWER(email) = ?', [$email])->exists())) {
                $skipped++;

                continue;
            }

            $nextNum = (Parishioner::count() + 1);
            $memberId = $prefix.str_pad((string) $nextNum, 3, '0', STR_PAD_LEFT);
            while (Parishioner::where('member_id', $memberId)->exists()) {
                $nextNum++;
                $memberId = $prefix.str_pad((string) $nextNum, 3, '0', STR_PAD_LEFT);
            }

            $ministry = ($data['ministry'] ?? '') !== '' ? $data['ministry'] : 'None';
            $pin = preg_replace('/[^\d]/', '', $data['pin'] ?? '');
            if (strlen($pin) !== 4) {
                $pin = (string) rand(1000, 9999);
            }

            Parishioner::create([
                'id' => 'par-'.time().'-'.rand(100, 999),
                'member_id' => $memberId,
                'name' => $name,
                'pin' => $pin,
                'zone' => $data['zone'] ?: 'Zone 1',
                'gkk' => $data['gkk'] ?: 'Sanctuary Main',
                'ministry' => $ministry,
                'email' => $email ?: null,
                'phone' => $data['phone'] ?? '',
                'date_of_birth' => ! empty($data['date of birth']) ? $data['date of birth'] : null,
                'gender' => $data['gender'] ?? null,
                'barangay' => $data['barangay'] ?? null,
                'address' => $data['address'] ?? null,
                'civil_status' => $data['civil status'] ?? null,
                'membership_status' => $data['membership status'] ?: 'Active',
                'is_active' => true,
                'join_date' => date('Y-m-d'),
                'email_verification_status' => 'pending',
            ]);
            $imported++;
        }
        fclose($handle);

        ActivityLog::record('IMPORT_PARISHIONERS', 'Parishioners Roster', "Bulk imported {$imported} parishioner(s) via CSV ({$skipped} skipped).");

        return response()->json([
            'success' => true,
            'imported' => $imported,
            'skipped' => $skipped,
            'message' => "Imported {$imported} parishioner(s) successfully ({$skipped} skipped as duplicates/invalid).",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Delete Parishioner
     */
    public function apiDeleteParishioner($id)
    {
        $parishioner = Parishioner::findOrFail($id);
        $this->authorize('delete', $parishioner);

        if (! $this->checkUserPermission(['delete-parishioner', 'delete members'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to delete parish members.',
            ], 403);
        }

        $name = $parishioner->name;
        $parishioner->delete();
        User::where('parishioner_id', $id)->delete();

        ActivityLog::record('DELETE_MEMBER', 'Parishioners Roster', "Deleted parish member {$name}");

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Archive Parishioner (Soft deactivate)
     */
    public function apiArchiveParishioner($id)
    {
        $parishioner = Parishioner::findOrFail($id);
        $this->authorize('archive', $parishioner);

        if (! $this->checkUserPermission(['archive members', 'delete members', 'delete-parishioner'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to archive parish members.',
            ], 403);
        }

        $parishioner->update(['is_active' => false]);

        ActivityLog::record('ARCHIVE_MEMBER', 'Member Management', "Archived member {$parishioner->name} ({$parishioner->member_id})");

        return response()->json([
            'success' => true,
            'message' => "Member {$parishioner->name} archived successfully.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Restore Parishioner
     */
    public function apiRestoreParishioner($id)
    {
        $parishioner = Parishioner::findOrFail($id);
        $this->authorize('restore', $parishioner);

        if (! $this->checkUserPermission(['restore members', 'create members', 'create-parishioner'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to restore archived members.',
            ], 403);
        }

        $parishioner->update(['is_active' => true]);

        ActivityLog::record('RESTORE_MEMBER', 'Member Management', "Restored member {$parishioner->name} ({$parishioner->member_id}) to active roster");

        return response()->json([
            'success' => true,
            'message' => "Member {$parishioner->name} restored successfully.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Store Mass Celebration
     */
    public function apiStoreMass(Request $request)
    {
        $this->authorize('create', MassCelebration::class);

        if (! $this->checkUserPermission(['create-mass', 'manage mass schedules'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to schedule new Mass celebrations.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string',
            'season' => 'required|string',
            'date' => 'required|string',
            'time' => 'required|string',
            'presider' => 'required|string',
            'language' => 'required|string',
            'typeBadge' => 'required|string',
        ]);

        $id = 'mass-'.time();
        $mass = MassCelebration::create([
            'id' => $id,
            'name' => $validated['name'],
            'season' => $validated['season'],
            'date' => $validated['date'],
            'time' => $validated['time'],
            'presider' => $validated['presider'],
            'language' => $validated['language'],
            'type_badge' => $validated['typeBadge'],
            'is_active' => false,
            'is_completed' => false,
        ]);

        $incomingSlots = $request->input('slots');

        $standardMinistries = [
            ['ministry' => 'Altar Server', 'count' => 5],
            ['ministry' => 'Choir', 'count' => 12],
            ['ministry' => 'Lector & Commentator', 'count' => 3],
            ['ministry' => 'LML', 'count' => 6],
            ['ministry' => 'Lourdes', 'count' => 6],
            ['ministry' => 'Usher', 'count' => 3],
            ['ministry' => 'Sound & Media AV', 'count' => 2],
            ['ministry' => 'SocCom', 'count' => 2],
            ['ministry' => 'Pianist & Organist', 'count' => 2],
        ];

        if (is_array($incomingSlots) && count($incomingSlots) > 0) {
            foreach ($incomingSlots as $s) {
                MassMinistrySlot::create([
                    'mass_id' => $mass->id,
                    'ministry' => $s['ministry'],
                    'required_count' => (int) ($s['requiredCount'] ?? 2),
                ]);
            }
        } else {
            foreach ($standardMinistries as $m) {
                MassMinistrySlot::create([
                    'mass_id' => $mass->id,
                    'ministry' => $m['ministry'],
                    'required_count' => $m['count'],
                ]);
            }
        }

        // Auto-activate if no active mass currently exists or is completed
        $currentActiveId = ParishSetting::get('active_mass_id', '');
        $currentActive = MassCelebration::where('id', $currentActiveId)->where('is_completed', false)->first();
        if (! $currentActive) {
            MassCelebration::where('is_active', true)->update(['is_active' => false]);
            $mass->update(['is_active' => true]);
            ParishSetting::set('active_mass_id', $mass->id);
        }

        ActivityLog::record('CREATE_MASS', 'Mass Celebrations', "Created Mass celebration '{$mass->name}' on {$mass->date}");

        return response()->json(['success' => true, 'massId' => $mass->id, 'state' => $this->getParishState()]);
    }

    /**
     * API: Mark Mass as Completed (Moved to History with Service Records)
     */
    public function apiCompleteMass(Request $request, $id)
    {
        $mass = MassCelebration::findOrFail($id);
        $this->authorize('complete', $mass);

        if (! $this->checkUserPermission(['complete-mass', 'complete mass'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to complete Mass celebrations.',
            ], 403);
        }

        $mass->update([
            'is_completed' => true,
            'completed_at' => now(),
            'is_active' => false,
        ]);

        $this->recordAbsencesForCompletedMass($mass);

        // Find the next upcoming non-completed mass chronologically
        $remainingUpcoming = MassCelebration::where('is_completed', false)
            ->get()
            ->sortBy(function ($m) {
                return strtotime($m->date->format('Y-m-d').' '.$m->time);
            })
            ->values();

        $nextMass = $remainingUpcoming->first();

        if ($nextMass) {
            MassCelebration::where('id', '!=', $nextMass->id)->update(['is_active' => false]);
            $nextMass->update(['is_active' => true]);
            ParishSetting::set('active_mass_id', $nextMass->id);
        } else {
            MassCelebration::where('is_active', true)->update(['is_active' => false]);
            ParishSetting::set('active_mass_id', '');
        }

        ActivityLog::record('COMPLETE_MASS', 'Mass Celebrations', "Completed Mass celebration '{$mass->name}'");

        return response()->json([
            'success' => true,
            'message' => "Mass '{$mass->name}' marked as completed.",
            'nextActiveMassId' => $nextMass ? $nextMass->id : '',
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Re-open Completed Mass (Move back to Upcoming)
     */
    public function apiReopenMass(Request $request, $id)
    {
        $mass = MassCelebration::findOrFail($id);
        $this->authorize('reopen', $mass);

        if (! $this->checkUserPermission(['reopen-mass', 'manage mass schedules'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to reopen completed Mass celebrations.',
            ], 403);
        }

        $mass->update([
            'is_completed' => false,
            'completed_at' => null,
        ]);

        // Remove auto-generated absence records if reopened
        AttendanceRecord::where('mass_id', $mass->id)
            ->where('status', 'Absent')
            ->where('method', 'System Auto')
            ->delete();

        $currentActiveId = ParishSetting::get('active_mass_id', '');
        $currentActive = MassCelebration::where('id', $currentActiveId)->where('is_completed', false)->first();

        if (! $currentActive) {
            MassCelebration::where('is_active', true)->update(['is_active' => false]);
            $mass->update(['is_active' => true]);
            ParishSetting::set('active_mass_id', $mass->id);
        }

        ActivityLog::record('REOPEN_MASS', 'Mass Celebrations', "Reopened Mass celebration '{$mass->name}'");

        return response()->json([
            'success' => true,
            'message' => "Mass '{$mass->name}' reopened.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Delete Mass Celebration
     */
    public function apiDeleteMass($id)
    {
        $mass = MassCelebration::findOrFail($id);
        $this->authorize('delete', $mass);

        if (! $this->checkUserPermission(['delete-mass', 'manage mass schedules'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to delete Mass celebrations.',
            ], 403);
        }

        $massName = $mass->name;

        foreach ($mass->slots as $slot) {
            MassSlotAssignment::where('mass_ministry_slot_id', $slot->id)->delete();
            $slot->delete();
        }

        AttendanceRecord::where('mass_id', $id)->update(['mass_id' => null]);
        $mass->delete();

        $currentActiveId = ParishSetting::get('active_mass_id');
        if ($currentActiveId === $id) {
            $nextUpcoming = MassCelebration::where('is_completed', false)
                ->get()
                ->sortBy(function ($m) {
                    return strtotime($m->date->format('Y-m-d').' '.$m->time);
                })
                ->values()
                ->first();

            if ($nextUpcoming) {
                MassCelebration::where('id', '!=', $nextUpcoming->id)->update(['is_active' => false]);
                $nextUpcoming->update(['is_active' => true]);
                ParishSetting::set('active_mass_id', $nextUpcoming->id);
            } else {
                ParishSetting::set('active_mass_id', '');
            }
        }

        ActivityLog::record('DELETE_MASS', 'Mass Celebrations', "Deleted Mass celebration '{$massName}'");

        return response()->json([
            'success' => true,
            'message' => 'Mass deleted successfully.',
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Update Mass Details
     */
    public function apiUpdateMass(Request $request, $id)
    {
        $mass = MassCelebration::findOrFail($id);
        $this->authorize('update', $mass);

        if (! $this->checkUserPermission(['edit-mass', 'manage mass schedules'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to edit Mass celebrations.',
            ], 403);
        }

        $mass->update($request->only([
            'name', 'season', 'date', 'time', 'presider', 'language', 'type_badge',
        ]));

        ActivityLog::record('EDIT_MASS', 'Mass Celebrations', "Updated details for Mass celebration '{$mass->name}'");

        return response()->json([
            'success' => true,
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Update Mass Slot Assignments
     */
    public function apiUpdateMassAssignments(Request $request, $id)
    {
        $mass = MassCelebration::with('slots.assignments')->findOrFail($id);
        $this->authorize('assignSlots', $mass);

        if (! $this->checkUserPermission(['assign-ministry-slots', 'assign ministry slots'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to assign ministry slots.',
            ], 403);
        }
        $slotsData = $request->input('slots', []);
        $forceOverride = (bool) $request->input('force_override', false);

        // Detect servant scheduling conflicts on the same date & time across other active Masses
        $allIncomingMemberIds = collect($slotsData)
            ->flatMap(fn ($s) => $s['assignedMemberIds'] ?? [])
            ->unique()
            ->values()
            ->all();

        if (! $forceOverride && ! empty($allIncomingMemberIds) && $mass->date && ! empty($mass->time)) {
            $overlappingMassIds = MassCelebration::where('id', '!=', $mass->id)
                ->where('is_completed', false)
                ->whereDate('date', $mass->date->format('Y-m-d'))
                ->where('time', $mass->time)
                ->pluck('id')
                ->all();

            if (! empty($overlappingMassIds)) {
                $conflictingAssignments = MassSlotAssignment::with(['slot.celebration', 'parishioner'])
                    ->whereIn('parishioner_id', $allIncomingMemberIds)
                    ->whereHas('slot', fn ($q) => $q->whereIn('mass_id', $overlappingMassIds))
                    ->get();

                if ($conflictingAssignments->isNotEmpty()) {
                    $conflicts = $conflictingAssignments->map(fn ($ca) => [
                        'parishionerId' => $ca->parishioner_id,
                        'parishionerName' => $ca->parishioner?->name ?? $ca->parishioner_id,
                        'parishioner_name' => $ca->parishioner?->name ?? $ca->parishioner_id,
                        'conflictingMass' => $ca->slot?->celebration?->name ?? 'Another Mass',
                        'conflicting_mass' => $ca->slot?->celebration?->name ?? 'Another Mass',
                        'date' => $mass->date->format('Y-m-d'),
                        'time' => $mass->time,
                    ])->values()->all();

                    return response()->json([
                        'success' => false,
                        'conflict' => true,
                        'message' => 'Schedule conflict detected: one or more servants are already assigned to another Mass at the same date and time.',
                        'conflicts' => $conflicts,
                    ], 409);
                }
            }
        }

        // Capture previously assigned members so we notify ONLY newly assigned servants
        $previousMemberIds = $mass->slots->flatMap(fn ($s) => $s->assignments->pluck('parishioner_id'))->unique()->all();

        foreach ($slotsData as $slotData) {
            $slot = MassMinistrySlot::where('mass_id', $mass->id)
                ->where('ministry', $slotData['ministry'])
                ->first();

            if (! $slot) {
                $slot = MassMinistrySlot::create([
                    'mass_id' => $mass->id,
                    'ministry' => $slotData['ministry'],
                    'required_count' => (int) ($slotData['requiredCount'] ?? 6),
                ]);
            } elseif (isset($slotData['requiredCount'])) {
                $slot->update(['required_count' => (int) $slotData['requiredCount']]);
            }

            // Replace assignments
            MassSlotAssignment::where('mass_ministry_slot_id', $slot->id)->delete();
            foreach ($slotData['assignedMemberIds'] ?? [] as $parishionerId) {
                MassSlotAssignment::create([
                    'mass_ministry_slot_id' => $slot->id,
                    'parishioner_id' => $parishionerId,
                ]);
            }
        }

        // Notify newly assigned Servants in-app
        $newlyAssignedIds = array_values(array_diff($allIncomingMemberIds, $previousMemberIds));
        if (! empty($newlyAssignedIds)) {
            $assignedUsers = User::whereIn('parishioner_id', $newlyAssignedIds)->get();
            app(ParishNotificationService::class)->notifyUsers(
                users: $assignedUsers,
                title: "New Duty Assignment: {$mass->name}",
                message: "You have been assigned to serve at {$mass->name} on {$mass->date?->format('Y-m-d')} at {$mass->time}.",
                category: 'duty_assignment',
                type: 'info',
                link: '/dashboard',
                dedupePrefix: "duty:{$mass->id}",
            );
        }

        ActivityLog::record('ASSIGN_MINISTRY_SLOTS', 'Ministry Slots', "Updated ministry slot assignments for '{$mass->name}'");

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Set Active Mass
     */
    public function apiSetActiveMass(Request $request, $id)
    {
        if (! $this->checkUserPermission(['manage mass schedules', 'create-mass', 'edit-mass', 'access-kiosk-checkin', 'record-kiosk-attendance'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not have permission to change the active Mass celebration.',
            ], 403);
        }

        $mass = MassCelebration::find($id);
        if ($mass && ! $mass->is_completed) {
            ParishSetting::set('active_mass_id', $id);
            MassCelebration::where('id', '!=', $id)->update(['is_active' => false]);
            $mass->update(['is_active' => true]);

            return response()->json(['success' => true, 'activeMassId' => $id, 'state' => $this->getParishState()]);
        }

        return response()->json([
            'success' => false,
            'message' => 'Cannot activate a completed or non-existent celebration.',
            'state' => $this->getParishState(),
        ], 422);
    }

    /**
     * API: Store New Admin
     */
    public function apiStoreAdmin(Request $request)
    {
        if (! $this->checkUserPermission(['manage-user-access', 'assign-roles', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to register administrators.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string',
            'title' => 'required|string',
            'role' => 'required|string',
            'username' => 'required|string',
            'email' => 'required|string',
            'pin' => 'required|string',
        ]);

        $username = str_starts_with($validated['username'], '@') ? $validated['username'] : '@'.$validated['username'];
        $initials = collect(explode(' ', $validated['name']))->map(fn ($n) => $n[0] ?? '')->take(2)->join('');
        $id = 'admin-'.time();

        $admin = Admin::create([
            'id' => $id,
            'name' => $validated['name'],
            'title' => $validated['title'],
            'role' => $validated['role'],
            'username' => $username,
            'email' => $validated['email'],
            'pin' => $validated['pin'],
            'initials' => strtoupper($initials ?: 'AD'),
            'avatar_color' => 'bg-indigo-600',
        ]);

        $requestedAccessRole = RoleSynchronizationService::normalizeRoleName($request->input('access_role', 'Staff')) ?? RoleSynchronizationService::ROLE_STAFF;
        $caller = Auth::user();
        if ($requestedAccessRole === RoleSynchronizationService::ROLE_SUPER_ADMIN && (! $caller || ! $caller->isSuperAdmin())) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only an existing Super Admin can create another Super Admin.',
            ], 403);
        }
        $canonicalSlug = RoleSynchronizationService::toSlug($requestedAccessRole);
        Role::firstOrCreate(['name' => $requestedAccessRole, 'guard_name' => 'web']);

        $adminUser = User::updateOrCreate(
            ['email' => $validated['email']],
            [
                'name' => $validated['name'],
                'password' => Hash::make($validated['pin']),
                'pin' => $validated['pin'],
                'role' => $canonicalSlug,
                'admin_id' => $admin->id,
            ]
        );
        $adminUser->syncRoles([$requestedAccessRole]);

        session(['current_admin_id' => $admin->id]);
        ParishSetting::set('current_admin_id', $admin->id);

        ActivityLog::record('CREATE_ADMIN', 'Access Control', "Registered new parish office personnel {$admin->name} with role {$requestedAccessRole}");

        return response()->json(['success' => true, 'adminId' => $admin->id, 'state' => $this->getParishState()]);
    }

    /**
     * API: Switch Active Admin
     */
    public function apiSwitchAdmin(Request $request, $id)
    {
        session(['current_admin_id' => $id]);
        ParishSetting::set('current_admin_id', $id);

        return response()->json(['success' => true, 'currentAdminId' => $id, 'state' => $this->getParishState()]);
    }

    /**
     * API: Reset Database with Parish Seeds
     */
    public function apiResetDatabase()
    {
        $caller = Auth::user();
        if (! $caller || ! $caller->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Super Admin role required to reset system database.',
            ], 403);
        }

        $seeder = new ParishDatabaseSeeder;
        $seeder->run();

        ActivityLog::record('RESET_DATABASE', 'System Maintenance', 'Reset parish database to defaults with 51 official permissions.');

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Set Liturgical Season (Advent, Christmas, Ordinary Time, Lent, Holy Week, Easter, Pentecost)
     */
    public function apiSetLiturgicalSeason(Request $request)
    {
        if (! $this->checkUserPermission(['manage-liturgical-season', 'manage settings'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to manage the liturgical season.',
            ], 403);
        }

        $validated = $request->validate([
            'season' => 'required|string|in:Advent,Christmas,Ordinary Time,Lent,Holy Week,Easter,Pentecost',
        ]);

        ParishSetting::set('liturgical_season', $validated['season']);

        ActivityLog::record('CHANGE_SEASON', 'Dashboard', "Changed parish liturgical season to '{$validated['season']}'");

        return response()->json([
            'success' => true,
            'liturgicalSeason' => $validated['season'],
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * =========================================================================
     * RBAC & AUTHENTICATION ENDPOINTS
     * =========================================================================
     */

    /**
     * API: Parishioner / Admin Login via Email/Username and 4-Digit PIN
     */
    public function apiLogin(Request $request)
    {
        $idField = $request->input('identifier') ?? $request->input('login') ?? $request->input('email');
        $pinField = $request->input('pin');

        if (empty($idField) || empty($pinField)) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide both your email/username and 4-digit PIN.',
            ], 422);
        }

        $identifier = trim(strtolower($idField));
        $pin = trim($pinField);

        // 1. Try finding directly by email in User
        $user = User::whereRaw('LOWER(email) = ?', [$identifier])->first();

        // 2. Try finding by username in Admin
        if (! $user) {
            $cleanUsername = str_starts_with($identifier, '@') ? $identifier : '@'.$identifier;
            $admin = Admin::whereRaw('LOWER(username) = ?', [strtolower($cleanUsername)])
                ->orWhereRaw('LOWER(username) = ?', [strtolower($identifier)])
                ->orWhereRaw('LOWER(email) = ?', [$identifier])
                ->first();

            if ($admin) {
                $user = User::where('email', $admin->email)->orWhere('admin_id', $admin->id)->first();
                if (! $user) {
                    $isSuperAdm = $admin->id === 'admin-1'
                        || str_contains(strtolower((string) $admin->role), 'super admin')
                        || str_contains(strtolower((string) $admin->role), 'parish priest');
                    $spatieRole = $isSuperAdm ? RoleSynchronizationService::ROLE_SUPER_ADMIN : RoleSynchronizationService::ROLE_STAFF;
                    Role::firstOrCreate(['name' => $spatieRole, 'guard_name' => 'web']);
                    $user = User::create([
                        'name' => $admin->name,
                        'email' => $admin->email,
                        'password' => Hash::make($admin->pin),
                        'pin' => $admin->pin,
                        'role' => RoleSynchronizationService::toSlug($spatieRole),
                        'admin_id' => $admin->id,
                    ]);
                    $user->syncRoles([$spatieRole]);
                }
            }
        }

        // 3. Try finding by member_id or email in Parishioner
        if (! $user) {
            $parishioner = Parishioner::whereRaw('LOWER(member_id) = ?', [$identifier])
                ->orWhereRaw('LOWER(email) = ?', [$identifier])
                ->first();

            if ($parishioner) {
                $email = ! empty($parishioner->email) ? $parishioner->email : 'member.'.strtolower($parishioner->member_id).'@fatimaparish.ph';
                $user = User::where('email', $email)->orWhere('parishioner_id', $parishioner->id)->first();
                if (! $user) {
                    $user = User::create([
                        'name' => $parishioner->name,
                        'email' => $email,
                        'password' => Hash::make($parishioner->pin),
                        'pin' => $parishioner->pin,
                        'role' => 'parishioner',
                        'parishioner_id' => $parishioner->id,
                    ]);
                    app(RoleSynchronizationService::class)->syncUserRole($user, 'login_auto_provision');
                }
            }
        }

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'No registered parishioner or admin account found with that email or username.',
            ], 404);
        }

        // Check account active status
        if (! $user->isActive()) {
            $statusName = ucfirst(strtolower((string) $user->status));

            return response()->json([
                'success' => false,
                'message' => "Your account is currently {$statusName}. Access to protected resources is denied. Please contact the Parish Administrator.",
            ], 403);
        }

        // PIN / Password matching verification (strictly verified against stored credentials)
        $pinMatches = ($user->pin && $user->pin === $pin) || Hash::check($pin, $user->password);
        if (! $pinMatches && $user->admin_id) {
            $adm = Admin::find($user->admin_id);
            if ($adm && $adm->pin === $pin) {
                $pinMatches = true;
            }
        }
        if (! $pinMatches && $user->parishioner_id) {
            $par = Parishioner::find($user->parishioner_id);
            if ($par && $par->pin === $pin) {
                $pinMatches = true;
            }
        }

        if (! $pinMatches) {
            return response()->json([
                'success' => false,
                'message' => 'Incorrect 4-digit PIN. Please verify your credentials and try again.',
            ], 401);
        }

        // Automatically ensure role is synchronized with current ministry/staff responsibilities on login
        app(RoleSynchronizationService::class)->syncUserRole($user, 'login_sync');
        $user->refresh()->load('roles');

        Auth::login($user);
        $request->session()->regenerate();

        session([
            'current_user_id' => $user->id,
            'current_user_role' => $user->role,
        ]);

        if ($user->admin_id) {
            session(['current_admin_id' => $user->admin_id]);
            ParishSetting::set('current_admin_id', $user->admin_id);
        }

        $isSuper = $user->isSuperAdmin();
        $allPermNames = Permission::all()->pluck('name')->values()->all();
        $userPerms = $isSuper
            ? $allPermNames
            : $user->getAllPermissions()->pluck('name')->values()->all();

        return response()->json([
            'success' => true,
            'user' => [
                'id' => (string) $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'pin' => $user->pin ?? '',
                'parishionerId' => $user->parishioner_id,
                'adminId' => $user->admin_id,
                'roles' => $user->getRoleNames()->values()->all(),
                'permissions' => $userPerms,
                'isSuperAdmin' => $isSuper,
            ],
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Logout
     */
    public function apiLogout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['success' => true]);
    }

    /**
     * Web Route: Logout and Redirect with Security Notice
     */
    public function webLogout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        session()->flash('security_notice', 'You have been securely signed out.');

        return redirect()->route('login');
    }

    /**
     * API: Session Validation Check
     */
    public function apiSessionCheck(Request $request)
    {
        $user = Auth::user();
        if (! $user || ! $user->isActive()) {
            return response()->json([
                'authenticated' => false,
                'message' => 'No active authenticated session found or session has expired.',
                'user' => null,
            ]);
        }

        $isSuper = $user->isSuperAdmin();
        $userPerms = $isSuper
            ? Permission::all()->pluck('name')->values()->all()
            : $user->getAllPermissions()->pluck('name')->values()->all();

        return response()->json([
            'authenticated' => true,
            'user' => [
                'id' => (string) $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'status' => $user->status ?? 'active',
                'roles' => $user->getRoleNames()->values()->all(),
                'permissions' => $userPerms,
                'isSuperAdmin' => $isSuper,
                'adminId' => $user->admin_id,
                'parishionerId' => $user->parishioner_id,
            ],
        ]);
    }

    /**
     * API: Get Roles List with Permissions
     */
    public function apiGetRoles()
    {
        if (! $this->checkUserPermission(['view-roles', 'manage-roles', 'manage roles', 'manage-user-access', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Permission to view roles is required.',
            ], 403);
        }

        $roles = Role::with('permissions')->get()->map(function ($r) {
            return [
                'id' => $r->id,
                'name' => $r->name,
                'guardName' => $r->guard_name,
                'isProtected' => in_array($r->name, RoleSynchronizationService::CANONICAL_ROLES, true),
                'permissions' => $r->permissions->pluck('name')->values()->all(),
                'usersCount' => User::role($r->name)->count(),
            ];
        });

        return response()->json(['success' => true, 'roles' => $roles]);
    }

    /**
     * API: Trigger Automatic Role Synchronization across all accounts (Super Admin only)
     */
    public function apiSyncAllRoles()
    {
        $caller = Auth::user();
        if (! $caller || ! $caller->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only Super Admin can trigger system-wide role synchronization.',
            ], 403);
        }

        $summary = app(RoleSynchronizationService::class)->reconcileAllAccounts('manual_super_admin_sync');

        return response()->json([
            'success' => true,
            'summary' => $summary,
            'message' => "Synchronized {$summary['total_users']} user accounts ({$summary['updated_count']} updated, {$summary['preserved_count']} preserved) across the 4 primary roles.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Create New Role (Locked to the 4 canonical roles)
     */
    public function apiCreateRole(Request $request)
    {
        if (! $this->checkUserPermission(['manage-roles', 'manage roles'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to manage roles.',
            ], 403);
        }

        return response()->json([
            'success' => false,
            'message' => 'The parish system strictly maintains four primary roles: Super Admin, Staff, Servant, and Parishioner.',
        ], 422);
    }

    /**
     * API: Update Permissions Assigned to a Role
     */
    public function apiUpdateRolePermissions(Request $request, $id)
    {
        if (! $this->checkUserPermission(['manage-permissions', 'manage permissions', 'manage-roles', 'manage roles'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to configure role permissions.',
            ], 403);
        }

        $role = Role::findOrFail($id);
        $caller = Auth::user();

        // Prevent non-Super-Admin users from modifying Super Admin or granting themselves additional permissions
        if ($caller && ! $caller->isSuperAdmin()) {
            if ($role->name === RoleSynchronizationService::ROLE_SUPER_ADMIN || $caller->hasRole($role->name)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Unauthorized: You cannot modify your own role permissions or Super Admin permissions.',
                ], 403);
            }
        }

        $validated = $request->validate([
            'permissions' => 'present|array',
            'permissions.*' => 'string|exists:permissions,name',
        ]);

        // Keep Super Admin with full access
        if ($role->name === RoleSynchronizationService::ROLE_SUPER_ADMIN) {
            $allPerms = Permission::all()->pluck('name')->all();
            $role->syncPermissions($allPerms);
        } else {
            $role->syncPermissions($validated['permissions']);
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        ActivityLog::record('UPDATE_ROLE_PERMISSIONS', 'Permissions Matrix', "Updated permissions for role '{$role->name}'");

        return response()->json([
            'success' => true,
            'message' => "Permissions for '{$role->name}' updated successfully.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Delete Role
     */
    public function apiDeleteRole($id)
    {
        if (! $this->checkUserPermission(['manage-roles', 'manage roles'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to delete roles.',
            ], 403);
        }

        $role = Role::findOrFail($id);

        if (in_array($role->name, RoleSynchronizationService::CANONICAL_ROLES, true)) {
            return response()->json([
                'success' => false,
                'message' => 'All four primary parish roles (Super Admin, Staff, Servant, Parishioner) are protected and cannot be deleted.',
            ], 403);
        }

        // Reassign any users with this role to 'Parishioner'
        $usersWithRole = User::role($role->name)->get();
        foreach ($usersWithRole as $u) {
            $u->update(['role' => 'parishioner']);
            $u->syncRoles([RoleSynchronizationService::ROLE_PARISHIONER]);
        }

        $roleName = $role->name;
        $role->delete();
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        ActivityLog::record('DELETE_ROLE', 'Role Matrix', "Deleted role '{$roleName}'");

        return response()->json([
            'success' => true,
            'message' => "Role '{$roleName}' removed successfully.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Get Permissions List
     */
    public function apiGetPermissions()
    {
        if (! $this->checkUserPermission(['view-permissions', 'manage-permissions', 'manage permissions', 'view-roles', 'manage-roles'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Permission to view permissions is required.',
            ], 403);
        }

        $permissions = Permission::with('roles')->get()->map(function ($p) {
            return [
                'id' => $p->id,
                'name' => $p->name,
                'guardName' => $p->guard_name,
                'category' => $p->category ?? 'General',
                'module' => $p->module ?? 'No module',
                'roles' => $p->roles->pluck('name')->values()->all(),
            ];
        });

        return response()->json(['success' => true, 'permissions' => $permissions]);
    }

    /**
     * API: Create New Permission
     */
    public function apiCreatePermission(Request $request)
    {
        if (! $this->checkUserPermission(['manage-permissions', 'manage permissions'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to create permissions.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:80',
            'category' => 'required|string|max:50',
            'module' => 'nullable|string|max:50',
        ]);

        $permSlug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', $validated['name']), '-'));

        if (Permission::where('name', $permSlug)->where('guard_name', 'web')->exists()) {
            return response()->json([
                'success' => false,
                'message' => "Permission '{$permSlug}' already exists.",
            ], 422);
        }

        $permission = Permission::create([
            'name' => $permSlug,
            'guard_name' => 'web',
            'category' => $validated['category'],
            'module' => $validated['module'] ?? 'Custom',
        ]);

        // Automatically assign new permission to Super Admin
        $superRole = Role::where('name', RoleSynchronizationService::ROLE_SUPER_ADMIN)->first();
        if ($superRole) {
            $superRole->givePermissionTo($permission);
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        ActivityLog::record('CREATE_PERMISSION', 'Permissions Matrix', "Created new permission key '{$permSlug}'");

        return response()->json([
            'success' => true,
            'permission' => $permission,
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Update User Role (User Access Control)
     */
    public function apiUpdateUserRole(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $this->authorize('update', $user);

        if (! $this->checkUserPermission(['manage-user-access', 'assign-roles', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to assign user roles.',
            ], 403);
        }

        $validated = $request->validate([
            'role' => 'required|string',
        ]);

        $canonicalDisplay = RoleSynchronizationService::normalizeRoleName($validated['role']);
        if (! $canonicalDisplay) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid role. Allowed primary roles are: Super Admin, Staff, Servant, Parishioner.',
            ], 422);
        }

        $caller = Auth::user();
        if (! $caller) {
            abort(403);
        }

        // Prevent users from modifying their own role or granting themselves privileges
        if ((int) $caller->id === (int) $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: You cannot modify your own role or grant yourself additional permissions.',
            ], 403);
        }

        $isCurrentlySuperAdmin = $user->isSuperAdmin();
        $isTargetSuperAdmin = $canonicalDisplay === RoleSynchronizationService::ROLE_SUPER_ADMIN;

        if (($isTargetSuperAdmin || $isCurrentlySuperAdmin) && ! $caller->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a Super Administrator can assign or revoke the Super Admin role.',
            ], 403);
        }

        // Guard against removing the last Super Admin
        if ($isCurrentlySuperAdmin && ! $isTargetSuperAdmin) {
            $superAdminCount = User::role(RoleSynchronizationService::ROLE_SUPER_ADMIN)->count();
            if ($superAdminCount <= 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'Cannot change role: There must be at least one active Super Admin in the parish system.',
                ], 403);
            }
        }

        $canonicalSlug = RoleSynchronizationService::toSlug($canonicalDisplay);
        Role::firstOrCreate(['name' => $canonicalDisplay, 'guard_name' => 'web']);

        $user->update(['role' => $canonicalSlug]);
        $user->syncRoles([$canonicalDisplay]);

        // If user is promoted to Super Admin or Staff, ensure verified Admin office record exists
        if (in_array($canonicalDisplay, [RoleSynchronizationService::ROLE_SUPER_ADMIN, RoleSynchronizationService::ROLE_STAFF], true) && empty($user->admin_id)) {
            $initials = collect(explode(' ', $user->name))->map(fn ($n) => $n[0] ?? '')->take(2)->join('');
            $admin = Admin::create([
                'id' => 'admin-'.time().'-'.rand(10, 99),
                'name' => $user->name,
                'title' => $canonicalDisplay === RoleSynchronizationService::ROLE_SUPER_ADMIN ? 'Co-Super Administrator' : 'Parish Office Staff',
                'role' => $canonicalDisplay === RoleSynchronizationService::ROLE_SUPER_ADMIN ? 'Super Admin' : 'Staff',
                'username' => '@'.strtolower(explode('@', $user->email)[0]),
                'email' => $user->email,
                'pin' => $user->pin ?: '1917',
                'initials' => strtoupper($initials ?: 'PA'),
                'avatar_color' => $canonicalDisplay === RoleSynchronizationService::ROLE_SUPER_ADMIN ? 'bg-amber-600' : 'bg-indigo-600',
            ]);
            $user->update(['admin_id' => $admin->id]);
        } elseif (in_array($canonicalDisplay, [RoleSynchronizationService::ROLE_SERVANT, RoleSynchronizationService::ROLE_PARISHIONER], true)) {
            // If Super Admin explicitly reassigns a Staff member to Servant/Parishioner,
            // remove their non-protected Admin record so RoleSynchronizationService does NOT re-promote them to Staff on login.
            if (! empty($user->admin_id) && $user->admin_id !== 'admin-1') {
                Admin::where('id', $user->admin_id)->delete();
            }
            if (! empty($user->email)) {
                Admin::where('id', '!=', 'admin-1')
                    ->whereRaw('LOWER(email) = ?', [strtolower(trim($user->email))])
                    ->delete();
            }
            if (! empty($user->admin_id)) {
                $user->update(['admin_id' => null]);
            }
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        ActivityLog::record('ASSIGN_USER_ROLE', 'User Access Control', "Assigned role '{$canonicalDisplay}' to user {$user->name}");

        return response()->json([
            'success' => true,
            'message' => "Role for {$user->name} updated to '{$canonicalDisplay}'.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Fr. Larry Creates Another Super Admin or Admin
     */
    public function apiCreateSuperAdminOrAdmin(Request $request)
    {
        if (! $this->checkUserPermission(['manage-user-access', 'assign-roles', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to create administrators.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|min:2|max:120',
            'email' => 'required|email|unique:users,email',
            'role' => 'required|string',
            'pin' => 'required|string|digits:4',
            'password' => 'nullable|string|min:4|max:100',
            'title' => 'nullable|string|max:120',
            'is_parish_priest' => 'nullable|boolean',
            'can_handle_appointments' => 'nullable|boolean',
        ]);

        $canonicalDisplay = RoleSynchronizationService::normalizeRoleName($validated['role']);
        if (! $canonicalDisplay) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid role. Allowed roles are: Super Admin, Staff, Servant, Parishioner.',
            ], 422);
        }
        $isSuperTarget = $canonicalDisplay === RoleSynchronizationService::ROLE_SUPER_ADMIN;
        $isOfficeRole = in_array($canonicalDisplay, [RoleSynchronizationService::ROLE_SUPER_ADMIN, RoleSynchronizationService::ROLE_STAFF], true);

        $caller = Auth::user();
        if ($isSuperTarget && (! $caller || ! $caller->isSuperAdmin())) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only an existing Super Administrator can create another Super Admin.',
            ], 403);
        }

        $adminId = null;
        if ($isOfficeRole) {
            $initials = collect(explode(' ', trim($validated['name'])))->map(fn ($n) => $n[0] ?? '')->take(2)->join('');
            $username = '@'.strtolower(explode('@', $validated['email'])[0]);
            $defaultTitle = $isSuperTarget ? 'Super Administrator' : 'Parish Office Staff';

            $admin = Admin::create([
                'id' => 'admin-'.time().'-'.rand(10, 99),
                'name' => trim($validated['name']),
                'title' => trim((string) ($validated['title'] ?? '')) ?: $defaultTitle,
                'role' => $isSuperTarget ? 'Super Admin' : 'Staff',
                'username' => $username,
                'email' => strtolower(trim($validated['email'])),
                'pin' => $validated['pin'],
                'initials' => strtoupper($initials ?: 'PA'),
                'avatar_color' => $isSuperTarget ? 'bg-amber-600' : 'bg-indigo-600',
            ]);
            $adminId = $admin->id;
        }

        Role::firstOrCreate(['name' => $canonicalDisplay, 'guard_name' => 'web']);
        $secretToHash = ! empty($validated['password']) ? $validated['password'] : $validated['pin'];
        $isParishPriest = $isSuperTarget && (bool) ($validated['is_parish_priest'] ?? false);
        $canHandleAppts = $isParishPriest
            || ($isOfficeRole && (bool) ($validated['can_handle_appointments'] ?? ($canonicalDisplay === RoleSynchronizationService::ROLE_STAFF)));

        $user = User::create([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($secretToHash),
            'pin' => $validated['pin'],
            'role' => RoleSynchronizationService::toSlug($canonicalDisplay),
            'status' => 'active',
            'admin_id' => $adminId,
            'is_parish_priest' => $isParishPriest,
            'can_handle_appointments' => $canHandleAppts,
        ]);
        $user->syncRoles([$canonicalDisplay]);

        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        ActivityLog::record('CREATE_USER', 'User Management', "Created {$canonicalDisplay} account for {$user->name} ({$user->email})");

        return response()->json([
            'success' => true,
            'message' => "{$user->name} registered as {$canonicalDisplay}.",
            'user' => [
                'id' => (string) $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'status' => $user->status,
            ],
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Update User Account Information (User Management)
     */
    public function apiUpdateUserAccount(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $this->authorize('update', $user);

        if (! $this->checkUserPermission(['manage-user-access', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Permission to manage users is required.',
            ], 403);
        }

        $caller = Auth::user();
        if ($user->isSuperAdmin() && (! $caller || ! $caller->isSuperAdmin())) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a Super Admin can modify a Super Admin account.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|min:2|max:120',
            'email' => 'required|email|unique:users,email,'.$user->id,
            'status' => 'nullable|string|in:active,inactive',
            'title' => 'nullable|string|max:120',
            'is_parish_priest' => 'nullable|boolean',
            'can_handle_appointments' => 'nullable|boolean',
        ]);

        if (isset($validated['status']) && $validated['status'] === 'inactive') {
            if ($caller && (int) $caller->id === (int) $user->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'You cannot deactivate your own account.',
                ], 403);
            }
            if ($user->isSuperAdmin() && User::role(RoleSynchronizationService::ROLE_SUPER_ADMIN)->where('status', '!=', 'inactive')->count() <= 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'Cannot deactivate the sole active Super Admin.',
                ], 403);
            }
        }

        $oldName = $user->name;
        $oldEmail = $user->email;
        $oldStatus = $user->status ?? 'active';

        $updateData = [
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'status' => $validated['status'] ?? $oldStatus,
        ];

        // Only Super Admin can designate Parish Priest or Appointment Personnel flags
        if ($caller && $caller->isSuperAdmin()) {
            if (array_key_exists('is_parish_priest', $validated)) {
                $updateData['is_parish_priest'] = $user->isSuperAdmin() && (bool) $validated['is_parish_priest'];
                if ($updateData['is_parish_priest']) {
                    $updateData['can_handle_appointments'] = true;
                }
            }
            if (array_key_exists('can_handle_appointments', $validated)) {
                $updateData['can_handle_appointments'] = ($user->isSuperAdmin() || $user->isStaff()) && (bool) $validated['can_handle_appointments'];
            }
        }

        $user->update($updateData);

        if ($user->admin_id) {
            $admin = Admin::find($user->admin_id);
            if ($admin) {
                $admin->update([
                    'name' => $user->name,
                    'email' => $user->email,
                    'title' => ! empty($validated['title']) ? trim($validated['title']) : $admin->title,
                ]);
            }
        }

        if ($user->parishioner_id) {
            $parishioner = Parishioner::find($user->parishioner_id);
            if ($parishioner) {
                $parishioner->update([
                    'name' => $user->name,
                    'email' => $user->email,
                ]);
            }
        }

        ActivityLog::record(
            'UPDATE_USER',
            'User Management',
            "Updated user #{$user->id}: name '{$oldName}' -> '{$user->name}', email '{$oldEmail}' -> '{$user->email}', status '{$oldStatus}' -> '{$user->status}'."
        );

        return response()->json([
            'success' => true,
            'message' => "User account for {$user->name} updated successfully.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Activate or Deactivate a User Account
     */
    public function apiToggleUserStatus(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $this->authorize('update', $user);

        if (! $this->checkUserPermission(['manage-user-access', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Permission to manage users is required.',
            ], 403);
        }

        $caller = Auth::user();
        if ($caller && (int) $caller->id === (int) $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: You cannot deactivate your own account.',
            ], 403);
        }

        if ($user->isSuperAdmin() && (! $caller || ! $caller->isSuperAdmin())) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a Super Admin can change the status of a Super Admin account.',
            ], 403);
        }

        $targetStatus = $request->input('status');
        if (! in_array($targetStatus, ['active', 'inactive'], true)) {
            $targetStatus = $user->isActive() ? 'inactive' : 'active';
        }

        if ($targetStatus === 'inactive' && $user->isSuperAdmin()) {
            $activeSuperCount = User::role(RoleSynchronizationService::ROLE_SUPER_ADMIN)
                ->where(fn ($q) => $q->whereNull('status')->orWhere('status', 'active'))
                ->count();
            if ($activeSuperCount <= 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'Cannot deactivate the sole active Super Admin in the system.',
                ], 403);
            }
        }

        $user->update(['status' => $targetStatus]);

        $verb = $targetStatus === 'active' ? 'Activated' : 'Deactivated';
        ActivityLog::record('TOGGLE_USER_STATUS', 'User Management', "{$verb} user account {$user->name} ({$user->email}).");

        return response()->json([
            'success' => true,
            'status' => $targetStatus,
            'message' => "{$verb} account for {$user->name}.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Securely Reset User Password / 4-Digit PIN
     */
    public function apiResetUserPassword(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $this->authorize('update', $user);

        if (! $this->checkUserPermission(['manage-user-access', 'manage users'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Permission to reset user credentials is required.',
            ], 403);
        }

        $caller = Auth::user();
        if ($user->isSuperAdmin() && (! $caller || ! $caller->isSuperAdmin())) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Only a Super Admin can reset another Super Admin password.',
            ], 403);
        }

        $validated = $request->validate([
            'new_password' => 'required|string|min:4|max:100',
        ]);

        $newSecret = trim($validated['new_password']);
        $updates = [
            'password' => Hash::make($newSecret),
        ];

        // If a 4-digit PIN is provided, keep the kiosk/portal PIN in sync
        if (preg_match('/^\d{4}$/', $newSecret)) {
            $updates['pin'] = $newSecret;

            if ($user->admin_id) {
                Admin::where('id', $user->admin_id)->update(['pin' => $newSecret]);
            }
            if ($user->parishioner_id) {
                Parishioner::where('id', $user->parishioner_id)->update(['pin' => $newSecret]);
            }
        } else {
            // Clear legacy 4-digit PIN so old PIN cannot bypass the new strong password
            $updates['pin'] = null;
        }

        $user->update($updates);

        ActivityLog::record('RESET_USER_PASSWORD', 'User Management', "Reset login credentials for {$user->name} ({$user->email}).");

        return response()->json([
            'success' => true,
            'message' => "Password/PIN reset successfully for {$user->name}.",
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Get Activity Logs (Permission: 'view activity logs')
     */
    public function apiGetActivityLogs()
    {
        if (! $this->checkUserPermission(['view activity logs'])) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: Permission to view activity logs required.'], 403);
        }

        $logs = ActivityLog::latest()->take(150)->get();

        return response()->json(['success' => true, 'logs' => $logs]);
    }

    /**
     * API: Get Notifications (Strictly scoped to authenticated user)
     */
    public function apiGetNotifications()
    {
        $user = Auth::user();
        if (! $user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }
        if (! $this->checkUserPermission(['view notifications', 'view-dashboard'])) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: Permission to view notifications required.'], 403);
        }

        $notifications = Notification::where(function ($q) use ($user) {
            $q->where('user_id', $user->id)
                ->orWhere(function ($bq) {
                    $bq->whereNull('user_id')->whereIn('category', ['announcement', 'event', 'mass_schedule']);
                });
        })
            ->latest()
            ->take(100)
            ->get()
            ->map(function (Notification $n) {
                return [
                    'id' => $n->id,
                    'title' => $n->title,
                    'message' => $n->message,
                    'type' => $n->type,
                    'category' => $n->category ?? 'system',
                    'link' => $n->link,
                    'isRead' => (bool) $n->is_read,
                    'read_at' => $n->is_read ? ($n->read_at?->toIso8601String() ?? $n->updated_at?->toIso8601String()) : null,
                    'created_at' => $n->created_at?->toIso8601String(),
                    'timestamp' => $n->created_at ? $n->created_at->diffForHumans() : '',
                ];
            });

        return response()->json(['success' => true, 'notifications' => $notifications]);
    }

    /**
     * API: Mark Notification as Read (Owner-verified)
     */
    public function apiMarkNotificationRead($id)
    {
        $user = Auth::user();
        $notif = Notification::find($id);
        if ($notif) {
            if ($notif->user_id !== null && (! $user || (int) $notif->user_id !== (int) $user->id)) {
                return response()->json(['success' => false, 'message' => "Unauthorized: Cannot modify another user's notification."], 403);
            }
            $notif->update(['is_read' => true, 'read_at' => now()]);
        }

        return response()->json(['success' => true, 'state' => $this->getParishState()]);
    }

    /**
     * API: Mark All Notifications as Read for Authenticated User
     */
    public function apiMarkAllNotificationsRead()
    {
        $user = Auth::user();
        if (! $user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        Notification::where('user_id', $user->id)
            ->where('is_read', false)
            ->update(['is_read' => true, 'read_at' => now()]);

        return response()->json([
            'success' => true,
            'message' => 'All notifications marked as read.',
            'state' => $this->getParishState(),
        ]);
    }

    /**
     * API: Save System Settings (Permission: 'manage settings')
     */
    public function apiSaveSettings(Request $request)
    {
        if (! $this->checkUserPermission(['manage settings'])) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Your role does not possess the permission to manage system settings.',
            ], 403);
        }

        $validated = $request->validate([
            'parishName' => 'sometimes|required|string|min:3|max:160',
            'diocese' => 'sometimes|required|string|min:3|max:160',
            'gracePeriodMinutes' => 'sometimes|required|integer|min:0|max:60',
            'lateThresholdMinutes' => 'sometimes|required|integer|min:5|max:180',
            'contactEmail' => 'sometimes|required|email|max:160',
            'contactPhone' => 'sometimes|nullable|string|max:40',
            'liturgicalSeason' => 'sometimes|required|string|in:Ordinary Time,Advent,Christmas,Lent,Holy Week,Easter,Pentecost',
        ]);

        $changes = [];
        if (array_key_exists('parishName', $validated)) {
            ParishSetting::set('parish_name', trim($validated['parishName']));
            $changes[] = 'parish_name';
        }
        if (array_key_exists('diocese', $validated)) {
            ParishSetting::set('diocese', trim($validated['diocese']));
            $changes[] = 'diocese';
        }
        if (array_key_exists('gracePeriodMinutes', $validated)) {
            ParishSetting::set('grace_period_minutes', (string) $validated['gracePeriodMinutes']);
            $changes[] = 'grace_period_minutes';
        }
        if (array_key_exists('lateThresholdMinutes', $validated)) {
            ParishSetting::set('late_threshold_minutes', (string) $validated['lateThresholdMinutes']);
            $changes[] = 'late_threshold_minutes';
        }
        if (array_key_exists('contactEmail', $validated)) {
            ParishSetting::set('contact_email', strtolower(trim($validated['contactEmail'])));
            $changes[] = 'contact_email';
        }
        if (array_key_exists('contactPhone', $validated)) {
            ParishSetting::set('contact_phone', trim((string) $validated['contactPhone']));
            $changes[] = 'contact_phone';
        }
        if (array_key_exists('liturgicalSeason', $validated)) {
            ParishSetting::set('liturgical_season', $validated['liturgicalSeason']);
            $changes[] = 'liturgical_season';
        }

        $changedList = ! empty($changes) ? implode(', ', $changes) : 'configuration';
        ActivityLog::record('UPDATE_SETTINGS', 'System Settings', "Updated parish system settings ({$changedList}).");

        return response()->json([
            'success' => true,
            'message' => 'System settings updated successfully.',
            'state' => $this->getParishState(),
        ]);
    }
}
