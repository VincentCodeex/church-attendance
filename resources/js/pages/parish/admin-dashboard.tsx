import React, { useState, useEffect } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertCircle,
    ArrowRight,
    BarChart3,
    Calendar,
    CheckCircle2,
    Clock,
    FileSpreadsheet,
    FileText,
    LogOut,
    Menu,
    Key,
    Plus,
    RefreshCw,
    Shield,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    UserCheck,
    UserPlus,
    Users,
    X,
    Bell,
    Check,
    ClipboardList,
    Settings,
    UserX,
    AlertTriangle,
    RotateCcw,
    Mail,
    MailCheck,
    Send,
    Megaphone,
    CalendarCheck2,
    CalendarDays,
    Home,
    Sparkles,
    PieChart,
    Edit2,
    ChevronDown,
    ChevronRight,
    LayoutDashboard,
} from 'lucide-react';
import { isValidDob, isValidPhPhone, sanitizeDigits, todayIsoDate } from '@/lib/validation';
import { ParishCrest } from '@/components/parish/parish-crest';
import {
    loadParishState,
    saveParishState,
    clearParishSession,
    ParishState,
    playSanctuaryChime,
    isMassConcluded,
} from '@/lib/parish-store';
import {
    apiCheckIn,
    apiDeleteAttendance,
    apiUpdateAttendance,
    apiExcuseAttendance,
    apiReportAbsence,
    apiRevokeAbsence,
    apiAddParishioner,
    apiUpdateParishioner,
    apiDeleteParishioner,
    apiArchiveParishioner,
    apiRestoreParishioner,
    apiCreateMass,
    apiUpdateMassAssignments,
    apiSetActiveMass,
    apiResetDatabase,
    apiSetLiturgicalSeason,
    apiCompleteMass,
    apiReopenMass,
    apiDeleteMass,
    apiLogout,
    apiMarkNotificationRead,
    apiSaveSettings,
    apiVerifyMyEmailCode,
    apiResendMyVerificationEmail,
    apiUpdateOwnProfile,
} from '@/lib/parish-api';
import { getLiturgicalTheme, ALL_LITURGICAL_SEASONS, LITURGICAL_THEMES } from '@/lib/parish-theme';
import { AttendanceRecord, LiturgicalSeason, MassCelebration, MinistryType, Parishioner } from '@/types/parish';
import {
    LiturgicalAtmosphere,
    LiturgicalSeasonBanner,
    BethlehemStarSvg,
    PalmFrondSvg,
    CrownOfThornsCrossSvg,
    EasterLilySvg,
    PentecostDoveSvg,
    AdventWreathSvg,
    ChiRhoWheatSvg,
} from '@/components/parish/liturgical-decorations';
import { RealtimeKiosk } from '@/components/parish/realtime-kiosk';
import { MassRoster } from '@/components/parish/mass-roster';
import { MembersDatabase } from '@/components/parish/members-database';
import { PastoralReport } from '@/components/parish/pastoral-report';
import { RbacRolesMatrix } from '@/components/parish/rbac-roles-matrix';
import { RbacPermissionsTable } from '@/components/parish/rbac-permissions-table';
import { RbacUserAccess } from '@/components/parish/rbac-user-access';
import { ActivityLogs } from '@/components/parish/activity-logs';
import { SystemSettings } from '@/components/parish/system-settings';
import { AutomationManagement } from '@/components/parish/automation-management';
import { HouseholdManagement } from '@/components/parish/household-management';
import { MinistryManagement } from '@/components/parish/ministry-management';
import { AnnouncementCenter } from '@/components/parish/announcement-center';
import { AppointmentManagement } from '@/components/parish/appointment-management';
import { ParishEvents } from '@/components/parish/parish-events';
import { ParishAnalytics } from '@/components/parish/parish-analytics';

export type PortalType =
    | 'dashboard'
    | 'checkin'
    | 'schedules'
    | 'database'
    | 'households'
    | 'ministries'
    | 'announcements'
    | 'appointments'
    | 'events'
    | 'analytics'
    | 'reports'
    | 'roles'
    | 'permissions'
    | 'user-access'
    | 'logs'
    | 'settings'
    | 'automation';

interface ParishAdminDashboardProps {
    initialData?: ParishState;
    initialState?: ParishState;
    dashboardRole?: string;
    initialPortal?: PortalType;
}

export default function ParishAdminDashboard({ initialData, initialState, dashboardRole, initialPortal }: ParishAdminDashboardProps) {
    const pageProps = usePage().props as any;
    const serverAuthUser = pageProps?.auth?.user;
    const rawData = initialData || initialState;
    const [state, setState] = useState<ParishState>(() => loadParishState(rawData));
    const [activePortal, setActivePortal] = useState<PortalType>(initialPortal || 'dashboard');
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [openNavGroups, setOpenNavGroups] = useState<Record<string, boolean>>({
        parish: true,
        attendance: true,
        services: true,
        admin: false,
    });
    const toggleNavGroup = (key: string) => {
        setOpenNavGroups((prev) => ({ ...prev, [key]: !prev[key] }));
    };
    const [showSeasonModal, setShowSeasonModal] = useState(false);
    const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
    const [selectedRadarMinistry, setSelectedRadarMinistry] = useState<MinistryType | null>(null);
    const [reportingAbsenceMass, setReportingAbsenceMass] = useState<{ mass: MassCelebration; ministry?: string } | null>(null);
    const [absenceReason, setAbsenceReason] = useState<string>('Medical / Illness');
    const [absenceNotes, setAbsenceNotes] = useState<string>('');
    const [assignedDutyTab, setAssignedDutyTab] = useState<'upcoming' | 'history' | 'all'>('upcoming');
    const [isSubmittingAbsence, setIsSubmittingAbsence] = useState(false);

    // Active Authenticated User & RBAC Permissions (prefer live refreshed state so role sync updates immediately)
    const activeUser = state.currentUser || serverAuthUser;

    // Session validation: If no authenticated session is present, redirect to login
    useEffect(() => {
        if (!activeUser) {
            clearParishSession();
            window.location.href = '/login?unauthenticated=1';
        }
    }, [activeUser]);

    const toggleSidebar = () => {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setMobileDrawerOpen((prev) => !prev);
        } else {
            setSidebarCollapsed((prev) => !prev);
        }
    };

    const handleSelectPortal = (portal: PortalType) => {
        setActivePortal(portal);
        setMobileDrawerOpen(false);
    };

    const currentSeason: LiturgicalSeason = state.liturgicalSeason || 'Ordinary Time';
    const liturgicalTheme = getLiturgicalTheme(currentSeason);

    // Sync with initialData/initialState if it changes
    useEffect(() => {
        const fresh = initialData || initialState;
        if (fresh) {
            setState(fresh);
        }
    }, [initialData, initialState]);

    // Live database state sync on mount & periodic every 15s with session validation
    const syncState = () => {
        fetch('/api/parish/state')
            .then((res) => {
                if (res.status === 401 || res.status === 403) {
                    clearParishSession();
                    window.location.href = '/login?expired=1';
                    throw new Error('Session expired');
                }
                return res.json();
            })
            .then((fresh) => {
                if (fresh) {
                    if (!fresh.currentUser && !serverAuthUser) {
                        clearParishSession();
                        window.location.href = '/login?expired=1';
                        return;
                    }
                    if (fresh.masses) {
                        setState(fresh);
                        saveParishState(fresh);
                    }
                }
            })
            .catch((err) => console.error('Failed to sync live state:', err));
    };

    useEffect(() => {
        syncState();
        const interval = setInterval(syncState, 15000);

        // Multi-tab logout synchronization listener
        const handleStorageEvent = (e: StorageEvent) => {
            if (e.key === 'parish_session_event') {
                try {
                    const parsed = JSON.parse(e.newValue || '{}');
                    if (parsed.type === 'logout') {
                        clearParishSession();
                        window.location.href = '/login?logged_out=1';
                    }
                } catch {
                    // Ignore
                }
            }
        };
        window.addEventListener('storage', handleStorageEvent);

        // Immediate session validation when tab is focused or becomes visible
        const handleVisibilityOrFocus = () => {
            if (document.visibilityState === 'visible') {
                fetch('/api/parish/session-check')
                    .then((res) => res.json())
                    .then((data) => {
                        if (!data.authenticated) {
                            clearParishSession();
                            window.location.href = '/login?expired=1';
                        }
                    })
                    .catch(() => {});
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        window.addEventListener('focus', handleVisibilityOrFocus);

        return () => {
            clearInterval(interval);
            window.removeEventListener('storage', handleStorageEvent);
            document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
            window.removeEventListener('focus', handleVisibilityOrFocus);
        };
    }, []);

    // Active Admin (Sole Administrator: Fr. Hermes)
    const currentAdmin =
        state.admins.find((a) => a.id === state.currentAdminId) || state.admins[0] || {
            id: 'admin-1',
            name: "Fr. Hermes 'Larry' Sabud, SM",
            title: 'Parish Priest & Administrator',
            role: 'Parish Priest',
            username: '@fr.larry',
            email: 'fr.larry@fatimaparish.ph',
            pin: '1917',
            initials: 'FH',
            avatarColor: 'bg-amber-600',
        };

    if (!activeUser) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white font-sans p-4">
                <div className="text-center space-y-3">
                    <ShieldAlert className="size-10 text-amber-500 mx-auto animate-bounce" />
                    <p className="text-sm font-semibold tracking-wide">Validating authentication session...</p>
                    <p className="text-xs text-slate-400">Redirecting to login portal...</p>
                </div>
            </div>
        );
    }

    const effectiveRole = state.currentUser?.role || dashboardRole || activeUser.role;
    const isSuperAdmin =
        activeUser.role === 'super_admin' ||
        activeUser.role === 'Super Admin' ||
        activeUser.roles?.includes('Super Admin') ||
        Boolean(activeUser.isSuperAdmin);
    const isAdmin = isSuperAdmin;
    const isStaff =
        isSuperAdmin ||
        activeUser.role === 'staff' ||
        activeUser.role === 'Staff' ||
        activeUser.roles?.includes('Staff');
    const isServant =
        !isStaff &&
        (effectiveRole === 'servant' ||
            activeUser.role === 'servant' ||
            activeUser.roles?.includes('Servant'));
    const isParishionerOnly =
        !isStaff &&
        !isServant;
    const isParishioner = isServant || isParishionerOnly;
    const displayRoleLabel = isSuperAdmin
        ? 'Super Admin'
        : isStaff
        ? 'Staff'
        : isServant
        ? 'Servant'
        : 'Parishioner';
    const userPermissions = activeUser.permissions || [];

    const hasPerm = (required: string[]) => {
        if (isSuperAdmin) return true;
        return required.some((r) => userPermissions.includes(r));
    };

    const canAccessDashboard = hasPerm(['view-dashboard', 'view dashboard']) || isParishioner;
    const canAccessCheckin = hasPerm(['access-kiosk-checkin', 'access kiosk checkin']);
    const canAccessSchedules = hasPerm(['view-mass-schedules', 'view mass schedules']) || isParishioner;
    const canAccessDatabase = hasPerm(['view-parishioners-database', 'view members']);
    const canAccessReports = hasPerm(['view-pastoral-reports', 'view pastoral reports', 'generate reports']);
    const canAccessRoles = hasPerm(['view-roles', 'view roles']);
    const canAccessPermissions = hasPerm(['view-permissions', 'view permissions']);
    const canAccessUserControl = hasPerm(['manage-user-access', 'assign user roles']);
    const canAccessLogs = hasPerm(['view activity logs']);
    const canAccessSettings = hasPerm(['manage settings']);
    const canAccessAutomation = isSuperAdmin || isAdmin || hasPerm(['manage-automation', 'view-automation', 'manage settings']);
    const canViewNotifications = hasPerm(['view notifications']) || isParishioner;
    const canManageLiturgicalSeason = hasPerm(['manage-liturgical-season', 'manage settings']);

    // Integrated Parish Management Module Permissions
    const canAccessAnnouncements = isStaff || isParishioner || hasPerm(['view-announcements', 'manage-announcements']);
    const canManageAnnouncements = isStaff || hasPerm(['manage-announcements']);
    const canAccessAppointments = isStaff || isParishioner || hasPerm(['view-appointments', 'request-appointments', 'manage-appointments']);
    const canManageAppointments = isStaff || hasPerm(['manage-appointments']);
    const canAccessEvents = isStaff || isParishioner || hasPerm(['view-events', 'manage-events']);
    const canManageEvents = isStaff || hasPerm(['manage-events']);
    const canAccessHouseholds = isStaff || isParishioner || hasPerm(['view-households', 'manage-households']);
    const canManageHouseholds = isStaff || hasPerm(['manage-households']);
    const canAccessMinistries = isStaff || hasPerm(['manage-ministries', 'view-parishioners-database']);
    const canManageMinistries = isStaff || hasPerm(['manage-ministries']);
    const canAccessAnalytics = isStaff || hasPerm(['view-parish-analytics', 'view-pastoral-reports']);

    // Sub-action permissions
    const canCreateMember = hasPerm(['create-parishioner', 'create members']);
    const canEditMember = hasPerm(['edit-parishioner', 'edit members']);
    const canDeleteMember = hasPerm(['delete-parishioner', 'delete members']);
    const canArchiveMember = hasPerm(['archive members']);
    const canRestoreMember = hasPerm(['restore members']);

    const canDeleteAttendance = hasPerm(['delete-attendance-records', 'delete attendance records']);
    const canEditAttendance = hasPerm(['edit attendance']);
    const canExcuseAttendance = hasPerm(['mark absent excused']);

    const canScheduleMass = hasPerm(['schedule-mass', 'create mass']);
    const canUpdateMassAssignments = hasPerm(['update-mass-assignments', 'assign mass ministers']);
    const canCompleteMass = hasPerm(['complete-mass', 'complete mass']);
    const canReopenMass = hasPerm(['reopen-mass', 'reopen mass']);
    const canDeleteMass = hasPerm(['delete-mass', 'delete mass']);

    const canExportReports = hasPerm(['export-reports', 'export reports']);

    const unreadNotificationsCount = (state.notifications || []).filter((n) => !n.read_at).length;

    const userInitials = (activeUser.name || 'FH')
        .split(' ')
        .map((n: string) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'FH';

    // Linked parishioner record if active user is a parishioner
    const linkedParishioner = isParishioner
        ? state.parishioners.find((p) => p.id === activeUser.parishionerId || p.email === activeUser.email)
        : null;

    const isMyEmailVerified = Boolean(
        linkedParishioner &&
            (linkedParishioner.emailVerificationStatus === 'verified' || linkedParishioner.emailVerifiedAt)
    );

    // Parishioner in-dashboard 6-digit code email verification state
    const [verificationCodeInput, setVerificationCodeInput] = useState('');
    const [isVerifyingOwnEmail, setIsVerifyingOwnEmail] = useState(false);
    const [isResendingOwnEmail, setIsResendingOwnEmail] = useState(false);
    const [ownVerifyFeedback, setOwnVerifyFeedback] = useState<{
        type: 'success' | 'error' | 'info';
        message: string;
    } | null>(null);

    const handleVerifyOwnEmailCode = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanCode = verificationCodeInput.replace(/\D/g, '').trim();
        if (cleanCode.length !== 6) {
            setOwnVerifyFeedback({
                type: 'error',
                message: 'Please enter the exact 6-digit numeric verification code from your email.',
            });
            return;
        }

        setIsVerifyingOwnEmail(true);
        setOwnVerifyFeedback(null);
        try {
            const res = await apiVerifyMyEmailCode(cleanCode);
            if (res.success && linkedParishioner) {
                const nowIso = res.parishioner?.emailVerifiedAt || new Date().toISOString();
                const updatedParishioners = state.parishioners.map((p) =>
                    p.id === linkedParishioner.id
                        ? {
                              ...p,
                              emailVerificationStatus: 'verified' as const,
                              emailVerifiedAt: nowIso,
                              emailVerifiedAddress: res.parishioner?.emailVerifiedAddress || p.email,
                              emailDeliveryError: undefined,
                              emailDeliveryFailedAt: undefined,
                          }
                        : p
                );
                const nextState = { ...state, parishioners: updatedParishioners };
                setState(nextState);
                saveParishState(nextState);
                setVerificationCodeInput('');
                setOwnVerifyFeedback({
                    type: 'success',
                    message: res.message || 'Your email address has been verified! Your parishioner account is now officially verified.',
                });
            }
        } catch (err: any) {
            setOwnVerifyFeedback({
                type: 'error',
                message: err?.message || 'The verification code is invalid or expired. Please check your email or request a new code.',
            });
        } finally {
            setIsVerifyingOwnEmail(false);
        }
    };

    const handleResendOwnVerification = async () => {
        setIsResendingOwnEmail(true);
        setOwnVerifyFeedback(null);
        try {
            const res = await apiResendMyVerificationEmail();
            if (res.parishioner && linkedParishioner) {
                const updatedParishioners = state.parishioners.map((p) =>
                    p.id === linkedParishioner.id
                        ? {
                              ...p,
                              emailVerificationStatus: (res.parishioner?.emailVerificationStatus as any) || p.emailVerificationStatus,
                              emailVerificationSentAt: res.parishioner?.emailVerificationSentAt || new Date().toISOString(),
                          }
                        : p
                );
                const nextState = { ...state, parishioners: updatedParishioners };
                setState(nextState);
                saveParishState(nextState);
            }
            setOwnVerifyFeedback({
                type: res.status === 'verified' ? 'success' : 'info',
                message: res.message || 'A fresh 6-digit verification code has been sent to your email address.',
            });
        } catch (err: any) {
            setOwnVerifyFeedback({
                type: 'error',
                message: err?.message || 'Unable to resend verification code right now. Please try again shortly.',
            });
        } finally {
            setIsResendingOwnEmail(false);
        }
    };

    // Parishioner Self-Service "Edit My Profile" Modal State
    const [showEditProfileModal, setShowEditProfileModal] = useState(false);
    const [profilePhone, setProfilePhone] = useState('');
    const [profileDob, setProfileDob] = useState('');
    const [profileGender, setProfileGender] = useState('');
    const [profileCivilStatus, setProfileCivilStatus] = useState('');
    const [profileBarangay, setProfileBarangay] = useState('');
    const [profileAddress, setProfileAddress] = useState('');
    const [profileConsent, setProfileConsent] = useState(true);
    const [isSavingProfile, setIsSavingProfile] = useState(false);
    const [profileFeedback, setProfileFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const handleOpenEditProfile = () => {
        if (!linkedParishioner) return;
        setProfilePhone(linkedParishioner.phone || '');
        setProfileDob(linkedParishioner.dateOfBirth || '');
        setProfileGender(linkedParishioner.gender || '');
        setProfileCivilStatus(linkedParishioner.civilStatus || '');
        setProfileBarangay(linkedParishioner.barangay || '');
        setProfileAddress(linkedParishioner.address || '');
        setProfileConsent(true);
        setProfileFeedback(null);
        setShowEditProfileModal(true);
    };

    const handleSaveOwnProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileFeedback(null);

        const cleanPhone = sanitizeDigits(profilePhone, 11);
        if (cleanPhone && !isValidPhPhone(cleanPhone)) {
            setProfileFeedback({
                type: 'error',
                message: 'Contact number must be an 11-digit Philippine mobile number starting with 09.',
            });
            return;
        }
        if (profileDob && !isValidDob(profileDob)) {
            setProfileFeedback({
                type: 'error',
                message: 'Please enter a valid date of birth (cannot be in the future).',
            });
            return;
        }

        setIsSavingProfile(true);
        try {
            const res = await apiUpdateOwnProfile({
                phone: cleanPhone || undefined,
                dateOfBirth: profileDob || null,
                gender: profileGender || undefined,
                civilStatus: profileCivilStatus || undefined,
                barangay: profileBarangay.trim() || undefined,
                address: profileAddress.trim() || undefined,
                privacyConsent: profileConsent,
            });
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
            setProfileFeedback({ type: 'success', message: res.message || 'Your personal profile has been updated.' });
            setTimeout(() => setShowEditProfileModal(false), 900);
        } catch (err: any) {
            setProfileFeedback({ type: 'error', message: err?.message || 'Unable to update your profile.' });
        } finally {
            setIsSavingProfile(false);
        }
    };

    // Automatic portal access guard
    useEffect(() => {
        const hasAccess =
            (activePortal === 'dashboard' && canAccessDashboard) ||
            (activePortal === 'checkin' && canAccessCheckin) ||
            (activePortal === 'schedules' && canAccessSchedules) ||
            (activePortal === 'database' && canAccessDatabase) ||
            (activePortal === 'households' && canAccessHouseholds) ||
            (activePortal === 'ministries' && canAccessMinistries) ||
            (activePortal === 'announcements' && canAccessAnnouncements) ||
            (activePortal === 'appointments' && canAccessAppointments) ||
            (activePortal === 'events' && canAccessEvents) ||
            (activePortal === 'analytics' && canAccessAnalytics) ||
            (activePortal === 'reports' && canAccessReports) ||
            (activePortal === 'roles' && canAccessRoles) ||
            (activePortal === 'permissions' && canAccessPermissions) ||
            (activePortal === 'user-access' && canAccessUserControl) ||
            (activePortal === 'logs' && canAccessLogs) ||
            (activePortal === 'settings' && canAccessSettings) ||
            (activePortal === 'automation' && canAccessAutomation);

        if (!hasAccess) {
            if (canAccessDashboard) setActivePortal('dashboard');
            else if (canAccessAnnouncements) setActivePortal('announcements');
            else if (canAccessCheckin) setActivePortal('checkin');
            else if (canAccessSchedules) setActivePortal('schedules');
            else if (canAccessDatabase) setActivePortal('database');
            else if (canAccessReports) setActivePortal('reports');
            else if (canAccessRoles) setActivePortal('roles');
            else if (canAccessLogs) setActivePortal('logs');
            else if (canAccessSettings) setActivePortal('settings');
            else if (canAccessAutomation) setActivePortal('automation');
        }
    }, [
        activePortal,
        canAccessDashboard,
        canAccessCheckin,
        canAccessSchedules,
        canAccessDatabase,
        canAccessHouseholds,
        canAccessMinistries,
        canAccessAnnouncements,
        canAccessAppointments,
        canAccessEvents,
        canAccessAnalytics,
        canAccessReports,
        canAccessRoles,
        canAccessPermissions,
        canAccessUserControl,
        canAccessLogs,
        canAccessSettings,
        canAccessAutomation,
    ]);

    // Upcoming & Active Mass for Radar (only non-completed, non-concluded masses)
    const upcomingMasses = state.masses
        .filter((m) => !m.isCompleted && !isMassConcluded(m))
        .sort((a, b) => new Date(`${a.date} ${a.time}`).getTime() - new Date(`${b.date} ${b.time}`).getTime());
    const activeMass =
        upcomingMasses.find((m) => m.id === state.activeMassId) ||
        upcomingMasses[0] ||
        null;

    // Compute duty readiness for active mass
    const totalRequiredMinisters = activeMass
        ? activeMass.slots.reduce((acc, s) => acc + s.requiredCount, 0)
        : 0;

    const assignedIdsForActiveMass = activeMass
        ? activeMass.slots.flatMap((s) => s.assignedMemberIds)
        : [];

    const checkedInMinistersCount = activeMass
        ? assignedIdsForActiveMass.filter((id) =>
              state.attendances.some(
                  (a) => a.parishionerId === id && a.massId === activeMass.id
              )
          ).length
        : 0;

    const dutyReadinessPercent =
        totalRequiredMinisters > 0
            ? Math.round((checkedInMinistersCount / totalRequiredMinisters) * 100)
            : 0;

    // Overall Punctuality KPI
    const totalAtt = state.attendances.length;
    const onTimeAtt = state.attendances.filter((a) => a.status === 'On-Time').length;
    const punctualityScore = totalAtt > 0 ? Math.round((onTimeAtt / totalAtt) * 100) : 73;

    // Personal Punctuality & Activity for Parishioner
    const myAttendances = linkedParishioner
        ? state.attendances.filter((a) => a.parishionerId === linkedParishioner.id)
        : [];
    const myTotalAtt = myAttendances.length;
    const myOnTimeAtt = myAttendances.filter((a) => a.status === 'On-Time').length;
    const myGraceAtt = myAttendances.filter((a) => a.status === 'Grace Period').length;
    const myLateAtt = myAttendances.filter((a) => a.status === 'Late').length;
    const myAbsentAtt = myAttendances.filter((a) => a.status === 'Absent').length;
    const myExcusedAtt = myAttendances.filter((a) => a.status === 'Excused').length;
    const myAccountableDuties = myOnTimeAtt + myGraceAtt + myLateAtt + myAbsentAtt;
    const myPunctualityScore = myAccountableDuties > 0
        ? Math.round(((myOnTimeAtt * 1.0 + myGraceAtt * 0.7 + myLateAtt * 0.4) / myAccountableDuties) * 100)
        : 100;

    const myAllAssignedMasses = linkedParishioner
        ? state.masses
              .filter((m) => m.slots.some((s) => s.assignedMemberIds.includes(linkedParishioner.id)))
              .sort((a, b) => new Date(`${b.date} ${b.time}`).getTime() - new Date(`${a.date} ${a.time}`).getTime())
        : [];
    const myUpcomingAssignedMasses = myAllAssignedMasses.filter((m) => !m.isCompleted && !isMassConcluded(m));
    const myPastAssignedMasses = myAllAssignedMasses.filter((m) => m.isCompleted || isMassConcluded(m));
    const myUpcomingAssignedCount = myUpcomingAssignedMasses.length;

    const handleOpenReportAbsenceModal = (mass: MassCelebration, ministry?: string) => {
        setReportingAbsenceMass({ mass, ministry });
        setAbsenceReason('Medical / Illness');
        setAbsenceNotes('');
    };

    const handleConfirmReportAbsence = async () => {
        if (!reportingAbsenceMass || !linkedParishioner) return;
        const massId = reportingAbsenceMass.mass.id;
        const combinedReason = absenceNotes.trim()
            ? `${absenceReason}: ${absenceNotes.trim()}`
            : absenceReason;

        setIsSubmittingAbsence(true);

        // Optimistic UI update
        const tempId = `att-abs-${Date.now()}`;
        const newRecord: AttendanceRecord = {
            id: tempId,
            parishionerId: linkedParishioner.id,
            parishionerName: linkedParishioner.name,
            memberId: linkedParishioner.memberId,
            zone: linkedParishioner.zone,
            gkk: linkedParishioner.gkk || '',
            ministry: (reportingAbsenceMass.ministry as any) || linkedParishioner.ministry,
            massId: massId,
            massName: reportingAbsenceMass.mass.name,
            checkInTime: 'Declared Absent',
            date: reportingAbsenceMass.mass.date,
            status: 'Absent',
            method: 'Parishioner Self-Report',
            notes: combinedReason,
        };

        const updated = {
            ...state,
            attendances: [newRecord, ...state.attendances.filter((a) => !(a.parishionerId === linkedParishioner.id && a.massId === massId))],
        };
        setState(updated);
        saveParishState(updated);
        setReportingAbsenceMass(null);

        try {
            const res = await apiReportAbsence(massId, combinedReason, linkedParishioner.id);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Report absence error', err);
        } finally {
            setIsSubmittingAbsence(false);
        }
    };

    const handleRevokeAbsence = async (massId: string) => {
        if (!linkedParishioner) return;
        // Optimistic UI update
        const updated = {
            ...state,
            attendances: state.attendances.filter((a) => !(a.parishionerId === linkedParishioner.id && a.massId === massId && a.status === 'Absent')),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiRevokeAbsence(massId, linkedParishioner.id);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Revoke absence error', err);
        }
    };

    // Handlers with direct MySQL integration
    const handleCheckIn = async (record: Omit<AttendanceRecord, 'id'>) => {
        const tempId = `att-${Date.now()}`;
        const newRecord: AttendanceRecord = {
            ...record,
            id: tempId,
        };
        const updated = {
            ...state,
            attendances: [newRecord, ...state.attendances],
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiCheckIn(record);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Check-in error', err);
        }
    };

    const handleDeleteAttendance = async (id: string) => {
        const updated = {
            ...state,
            attendances: state.attendances.filter((a) => a.id !== id),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiDeleteAttendance(id);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Delete attendance error', err);
        }
    };

    const handleUpdateMass = async (updatedMass: MassCelebration) => {
        const updated = {
            ...state,
            masses: state.masses.map((m) => (m.id === updatedMass.id ? updatedMass : m)),
        };
        setState(updated);
        saveParishState(updated);

        try {
            await apiUpdateMassAssignments(updatedMass.id, updatedMass.slots);
        } catch (err) {
            console.error('Update mass error', err);
        }
    };

    const handleAddMass = async (newMass: MassCelebration) => {
        const remainingUpcoming = state.masses
            .filter((m) => !m.isCompleted)
            .sort((a, b) => new Date(`${a.date} ${a.time}`).getTime() - new Date(`${b.date} ${b.time}`).getTime());

        const nextActiveMassId = (!state.activeMassId || remainingUpcoming.length === 0)
            ? newMass.id
            : state.activeMassId;

        const updated = {
            ...state,
            masses: [...state.masses, newMass],
            activeMassId: nextActiveMassId,
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiCreateMass(newMass);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Add mass error', err);
        }
    };

    const handleCompleteMass = async (massId: string) => {
        // Optimistically calculate next upcoming mass
        const remainingUpcoming = state.masses
            .filter((m) => m.id !== massId && !m.isCompleted)
            .sort((a, b) => new Date(`${a.date} ${a.time}`).getTime() - new Date(`${b.date} ${b.time}`).getTime());
        const nextActiveId = remainingUpcoming.length > 0 ? remainingUpcoming[0].id : '';

        const updated = {
            ...state,
            activeMassId: nextActiveId,
            masses: state.masses.map((m) =>
                m.id === massId ? { ...m, isCompleted: true, completedAt: new Date().toISOString() } : m
            ),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiCompleteMass(massId);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Complete mass error', err);
        }
    };

    const handleReopenMass = async (massId: string) => {
        const nextActiveMassId = !state.activeMassId ? massId : state.activeMassId;
        const updated = {
            ...state,
            activeMassId: nextActiveMassId,
            masses: state.masses.map((m) =>
                m.id === massId ? { ...m, isCompleted: false, completedAt: undefined } : m
            ),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiReopenMass(massId);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Reopen mass error', err);
        }
    };

    const handleDeleteMass = async (massId: string) => {
        const remainingUpcoming = state.masses
            .filter((m) => m.id !== massId && !m.isCompleted)
            .sort((a, b) => new Date(`${a.date} ${a.time}`).getTime() - new Date(`${b.date} ${b.time}`).getTime());
        const nextActiveId = state.activeMassId === massId
            ? (remainingUpcoming[0]?.id || '')
            : state.activeMassId;

        const updated = {
            ...state,
            activeMassId: nextActiveId,
            masses: state.masses.filter((m) => m.id !== massId),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiDeleteMass(massId);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Delete mass error', err);
        }
    };

    const handleSetActiveMass = async (id: string) => {
        const updated = { ...state, activeMassId: id };
        setState(updated);
        saveParishState(updated);
        try {
            await apiSetActiveMass(id);
        } catch (err) {
            console.error('Set active mass error', err);
        }
    };

    const handleAddParishioner = async (newMember: Parishioner) => {
        const res = await apiAddParishioner({
            name: newMember.name,
            zone: newMember.zone,
            gkk: newMember.gkk,
            ministry: newMember.ministry || 'None',
            pin: newMember.pin,
            email: newMember.email,
            phone: newMember.phone,
            dateOfBirth: newMember.dateOfBirth || null,
            gender: newMember.gender,
            address: newMember.address,
            barangay: newMember.barangay,
            civilStatus: newMember.civilStatus,
            membershipStatus: newMember.membershipStatus || 'Active',
            householdId: newMember.householdId ?? null,
            householdRole: newMember.householdRole,
            privacyConsent: Boolean(newMember.privacyConsentAt),
        });

        if (res.state) {
            setState(res.state);
            saveParishState(res.state);
        } else if (res.parishioner) {
            const updated = {
                ...state,
                parishioners: [res.parishioner, ...state.parishioners],
            };
            setState(updated);
            saveParishState(updated);
        }

        return res;
    };

    const handleUpdateParishioner = async (updatedMember: Parishioner) => {
        const updated = {
            ...state,
            parishioners: state.parishioners.map((p) => (p.id === updatedMember.id ? updatedMember : p)),
        };
        setState(updated);
        saveParishState(updated);

        try {
            await apiUpdateParishioner(updatedMember.id, updatedMember);
        } catch (err) {
            console.error('Update parishioner error', err);
        }
    };

    const handleDeleteParishioner = async (id: string) => {
        const updated = {
            ...state,
            parishioners: state.parishioners.filter((p) => p.id !== id),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiDeleteParishioner(id);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Delete parishioner error', err);
        }
    };

    const handleArchiveParishioner = async (id: string) => {
        const updated = {
            ...state,
            parishioners: state.parishioners.map((p) => (p.id === id ? { ...p, is_active: false } : p)),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiArchiveParishioner(id);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Archive parishioner error', err);
        }
    };

    const handleRestoreParishioner = async (id: string) => {
        const updated = {
            ...state,
            parishioners: state.parishioners.map((p) => (p.id === id ? { ...p, is_active: true } : p)),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiRestoreParishioner(id);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Restore parishioner error', err);
        }
    };

    const handleUpdateAttendance = async (id: string, updates: Partial<AttendanceRecord>) => {
        const updated = {
            ...state,
            attendances: state.attendances.map((a) => (a.id === id ? { ...a, ...updates } : a)),
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiUpdateAttendance(id, updates);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Update attendance error', err);
        }
    };

    const handleExcuseAttendance = async (parishionerId: string, massId: string, reason?: string) => {
        try {
            const res = await apiExcuseAttendance(parishionerId, massId, reason);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Excuse attendance error', err);
        }
    };

    const handleMarkNotificationRead = async (id: string) => {
        const updated = {
            ...state,
            notifications: (state.notifications || []).map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)),
        };
        setState(updated);
        saveParishState(updated);

        try {
            await apiMarkNotificationRead(id);
        } catch (err) {
            console.error('Mark notification read error', err);
        }
    };

    const handleSaveSettings = async (settings: any) => {
        const updated = {
            ...state,
            systemSettings: settings,
        };
        setState(updated);
        saveParishState(updated);

        try {
            const res = await apiSaveSettings(settings);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Save settings error', err);
        }
    };

    const handleResetDefaults = async () => {
        if (confirm('Reset parish system and refresh the official diocesan roster in MySQL database churchattendace?')) {
            try {
                const res = await apiResetDatabase();
                if (res.state) {
                    setState(res.state);
                    saveParishState(res.state);
                }
            } catch (err) {
                alert('Database reset error: ' + (err as Error).message);
            }
        }
    };

    const handleChangeLiturgicalSeason = async (newSeason: LiturgicalSeason) => {
        if (!canManageLiturgicalSeason) {
            alert('Unauthorized: Only administrators with settings permission can change the liturgical season.');
            return;
        }
        const updated = { ...state, liturgicalSeason: newSeason };
        setState(updated);
        saveParishState(updated);
        setShowSeasonModal(false);

        try {
            const res = await apiSetLiturgicalSeason(newSeason);
            if (res.state) {
                setState(res.state);
                saveParishState(res.state);
            }
        } catch (err) {
            console.error('Set season error', err);
        }
    };

    const handleLogout = async () => {
        try {
            await apiLogout();
        } catch {
            // fallback
        }
        clearParishSession();
        window.location.href = '/login?logged_out=1';
    };

    return (
        <>
            <Head title="Our Lady of Fatima Parish" />

            <div className="flex h-screen w-full flex-col bg-slate-50 antialiased font-sans text-slate-800 overflow-hidden relative">
                {/* TOP HEADER: Clean Minimalist Navigation Bar */}
                <header className="h-14 bg-[#15284b] text-white flex items-center justify-between px-3 sm:px-5 border-b border-white/10 z-30 shrink-0 relative">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <button
                            type="button"
                            onClick={toggleSidebar}
                            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
                            aria-label="Toggle sidebar"
                        >
                            <Menu className="size-5" />
                        </button>

                        <div className="flex items-center gap-2.5 min-w-0">
                            <ParishCrest className="size-7 sm:size-8 shrink-0" />
                            <div className="min-w-0">
                                <h1 className="font-bold text-xs sm:text-sm tracking-tight font-serif text-white leading-tight truncate">
                                    Our Lady of Fatima Parish
                                </h1>
                                <p className="text-[10px] text-slate-300 leading-none truncate hidden sm:block">
                                    Diocese of Digos
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Header Right Actions */}
                    <div className="flex items-center gap-2 sm:gap-2.5">
                        {/* Liturgical Season Selector */}
                        {canManageLiturgicalSeason && (
                            <button
                                type="button"
                                onClick={() => setShowSeasonModal(true)}
                                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-amber-200 transition-colors cursor-pointer border border-white/10"
                                title="Liturgical Season"
                            >
                                <span className="size-2 rounded-full bg-amber-400" />
                                <span>{currentSeason}</span>
                            </button>
                        )}

                        {/* Notifications Bell */}
                        {canViewNotifications && (
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setShowNotificationsDropdown((prev) => !prev)}
                                    className="relative rounded-lg p-1.5 text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                    aria-label="Notifications"
                                >
                                    <Bell className="size-4.5" />
                                    {unreadNotificationsCount > 0 && (
                                        <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-[#15284b]">
                                            {unreadNotificationsCount}
                                        </span>
                                    )}
                                </button>

                                {/* Notifications Dropdown */}
                                {showNotificationsDropdown && (
                                    <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white text-slate-800 shadow-lg border border-slate-200 z-50 overflow-hidden">
                                        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
                                            <span className="font-semibold text-xs text-slate-800">
                                                Notifications
                                            </span>
                                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                                {unreadNotificationsCount} unread
                                            </span>
                                        </div>

                                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                                            {(!state.notifications || state.notifications.length === 0) ? (
                                                <div className="p-6 text-center text-xs text-slate-400">
                                                    No notifications.
                                                </div>
                                            ) : (
                                                state.notifications.map((notif) => (
                                                    <div
                                                        key={notif.id}
                                                        onClick={() => handleMarkNotificationRead(notif.id)}
                                                        className={`p-3 text-xs transition-colors cursor-pointer ${
                                                            notif.read_at
                                                                ? 'bg-white hover:bg-slate-50 opacity-75'
                                                                : 'bg-sky-50/50 hover:bg-sky-50'
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between mb-0.5">
                                                            <span className="font-semibold text-slate-900 text-xs">
                                                                {notif.title}
                                                            </span>
                                                            <span className="text-[10px] text-slate-400">
                                                                {new Date(notif.created_at || notif.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </span>
                                                        </div>
                                                        <p className="text-[11px] text-slate-600 leading-relaxed">
                                                            {notif.message}
                                                        </p>
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        <div className="p-2 bg-slate-50 border-t border-slate-200 text-center">
                                            <button
                                                type="button"
                                                onClick={() => setShowNotificationsDropdown(false)}
                                                className="text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                                            >
                                                Close
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Quick Settings Icon */}
                        {canAccessSettings && (
                            <button
                                type="button"
                                onClick={() => handleSelectPortal('settings')}
                                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                                    activePortal === 'settings'
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                                }`}
                                title="Settings"
                            >
                                <Settings className="size-4.5" />
                            </button>
                        )}

                        {/* User Profile Mini Badge */}
                        <div className="flex items-center gap-2 pl-2.5 pr-1 border-l border-white/15 shrink-0">
                            <div className="flex size-7 items-center justify-center rounded-lg bg-amber-400 text-slate-950 font-bold text-xs shrink-0">
                                {userInitials}
                            </div>
                            <div className="hidden sm:block text-left max-w-[130px]">
                                <div className="text-xs font-semibold text-white leading-tight truncate">
                                    {activeUser.name.split(' ').slice(0, 2).join(' ')}
                                </div>
                                <div className="text-[10px] text-amber-200/90 leading-none truncate mt-0.5">
                                    {displayRoleLabel}
                                </div>
                            </div>
                        </div>
                    </div>
                </header>

                {/* =========================================================================
                    PAGE BODY: COLLAPSIBLE SIDEBAR + MAIN CONTENT
                   ========================================================================= */}
                <div className="flex-1 flex overflow-hidden relative">
                    {/* Mobile Backdrop for Drawer */}
                    {mobileDrawerOpen && (
                        <div
                            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden transition-opacity"
                            onClick={() => setMobileDrawerOpen(false)}
                        />
                    )}

                    {/* LEFT SIDEBAR: Minimalist Collapsible Navigation */}
                    <aside
                        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-[#112038] border-r border-white/10 text-slate-300 flex flex-col justify-between transition-all duration-200 ease-in-out lg:static lg:z-30 lg:translate-x-0 ${
                            mobileDrawerOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
                        } ${sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'} shrink-0`}
                    >
                        {/* Mobile Drawer Header */}
                        <div className="flex items-center justify-between px-4 py-3 lg:hidden border-b border-white/10">
                            <div className="flex items-center gap-2">
                                <ParishCrest className="size-6 shrink-0" />
                                <span className="font-semibold text-xs text-white font-serif">Navigation</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(false)}
                                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                aria-label="Close menu"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        {/* Grouped Sidebar Navigation with Expandable Submenus */}
                        <div className="p-2.5 space-y-1.5 overflow-y-auto flex-1">
                            {/* 1. Dashboard (Top-level) */}
                            {canAccessDashboard && (
                                <button
                                    type="button"
                                    onClick={() => handleSelectPortal('dashboard')}
                                    title="Dashboard"
                                    className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                                        activePortal === 'dashboard'
                                            ? 'bg-amber-400 text-slate-950 font-semibold'
                                            : 'text-slate-200 hover:bg-white/10 hover:text-white'
                                    }`}
                                >
                                    <LayoutDashboard className="size-4 shrink-0" />
                                    {!sidebarCollapsed && <span className="truncate">Dashboard</span>}
                                </button>
                            )}

                            {/* 2. Parish Management Submenu */}
                            {(canAccessDatabase || canAccessHouseholds || canAccessMinistries) && (
                                <div className="pt-1">
                                    {!sidebarCollapsed ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => toggleNavGroup('parish')}
                                                className="w-full flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Users className="size-3.5" />
                                                    <span>Parish Management</span>
                                                </span>
                                                {openNavGroups.parish ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                            </button>
                                            {openNavGroups.parish && (
                                                <div className="mt-0.5 ml-3 pl-2.5 border-l border-white/10 space-y-0.5">
                                                    {canAccessDatabase && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('database')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'database'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Users className="size-3.5 shrink-0" />
                                                            <span className="truncate">Parishioners</span>
                                                        </button>
                                                    )}
                                                    {canAccessHouseholds && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('households')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'households'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Home className="size-3.5 shrink-0" />
                                                            <span className="truncate">{isParishioner ? 'My Household' : 'Households'}</span>
                                                        </button>
                                                    )}
                                                    {canAccessMinistries && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('ministries')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'ministries'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Sparkles className="size-3.5 shrink-0" />
                                                            <span className="truncate">Ministries</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="space-y-1">
                                            {canAccessDatabase && (
                                                <button type="button" title="Parishioners" onClick={() => handleSelectPortal('database')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'database' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Users className="size-4" /></button>
                                            )}
                                            {canAccessHouseholds && (
                                                <button type="button" title="Households" onClick={() => handleSelectPortal('households')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'households' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Home className="size-4" /></button>
                                            )}
                                            {canAccessMinistries && (
                                                <button type="button" title="Ministries" onClick={() => handleSelectPortal('ministries')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'ministries' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Sparkles className="size-4" /></button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 3. Attendance Submenu */}
                            {(canAccessCheckin || canAccessSchedules || canAccessReports) && (
                                <div className="pt-1">
                                    {!sidebarCollapsed ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => toggleNavGroup('attendance')}
                                                className="w-full flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                                            >
                                                <span className="flex items-center gap-2">
                                                    <UserCheck className="size-3.5" />
                                                    <span>Attendance</span>
                                                </span>
                                                {openNavGroups.attendance ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                            </button>
                                            {openNavGroups.attendance && (
                                                <div className="mt-0.5 ml-3 pl-2.5 border-l border-white/10 space-y-0.5">
                                                    {canAccessCheckin && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('checkin')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'checkin'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <UserCheck className="size-3.5 shrink-0" />
                                                            <span className="truncate">{isParishioner ? 'Attendance History' : 'Check-In'}</span>
                                                        </button>
                                                    )}
                                                    {canAccessSchedules && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('schedules')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'schedules'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Calendar className="size-3.5 shrink-0" />
                                                            <span className="truncate">Mass Schedules</span>
                                                        </button>
                                                    )}
                                                    {canAccessReports && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('reports')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'reports'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <BarChart3 className="size-3.5 shrink-0" />
                                                            <span className="truncate">Attendance Reports</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="space-y-1">
                                            {canAccessCheckin && (
                                                <button type="button" title="Check-In" onClick={() => handleSelectPortal('checkin')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'checkin' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><UserCheck className="size-4" /></button>
                                            )}
                                            {canAccessSchedules && (
                                                <button type="button" title="Mass Schedules" onClick={() => handleSelectPortal('schedules')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'schedules' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Calendar className="size-4" /></button>
                                            )}
                                            {canAccessReports && (
                                                <button type="button" title="Attendance Reports" onClick={() => handleSelectPortal('reports')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'reports' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><BarChart3 className="size-4" /></button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 4. Parish Services Submenu */}
                            {(canAccessAnnouncements || canAccessAppointments || canAccessEvents) && (
                                <div className="pt-1">
                                    {!sidebarCollapsed ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => toggleNavGroup('services')}
                                                className="w-full flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Megaphone className="size-3.5" />
                                                    <span>Parish Services</span>
                                                </span>
                                                {openNavGroups.services ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                            </button>
                                            {openNavGroups.services && (
                                                <div className="mt-0.5 ml-3 pl-2.5 border-l border-white/10 space-y-0.5">
                                                    {canAccessAnnouncements && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('announcements')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'announcements'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Megaphone className="size-3.5 shrink-0" />
                                                            <span className="truncate">Announcements</span>
                                                        </button>
                                                    )}
                                                    {canAccessAppointments && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('appointments')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'appointments'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <CalendarCheck2 className="size-3.5 shrink-0" />
                                                            <span className="truncate">Appointments</span>
                                                        </button>
                                                    )}
                                                    {canAccessEvents && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('events')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'events'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <CalendarDays className="size-3.5 shrink-0" />
                                                            <span className="truncate">Events</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="space-y-1">
                                            {canAccessAnnouncements && (
                                                <button type="button" title="Announcements" onClick={() => handleSelectPortal('announcements')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'announcements' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Megaphone className="size-4" /></button>
                                            )}
                                            {canAccessAppointments && (
                                                <button type="button" title="Appointments" onClick={() => handleSelectPortal('appointments')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'appointments' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><CalendarCheck2 className="size-4" /></button>
                                            )}
                                            {canAccessEvents && (
                                                <button type="button" title="Events" onClick={() => handleSelectPortal('events')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'events' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><CalendarDays className="size-4" /></button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 5. Analytics (Top-level for Staff & Super Admin) */}
                            {canAccessAnalytics && (
                                <div className="pt-1">
                                    <button
                                        type="button"
                                        onClick={() => handleSelectPortal('analytics')}
                                        title="Analytics"
                                        className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                                            activePortal === 'analytics'
                                                ? 'bg-amber-400 text-slate-950 font-semibold'
                                                : 'text-slate-200 hover:bg-white/10 hover:text-white'
                                        }`}
                                    >
                                        <PieChart className="size-4 shrink-0" />
                                        {!sidebarCollapsed && <span className="truncate">Analytics</span>}
                                    </button>
                                </div>
                            )}

                            {/* 6. Administration Submenu (Super Admin / Authorized Only) */}
                            {(canAccessRoles || canAccessPermissions || canAccessUserControl || canAccessLogs || canAccessSettings || canAccessAutomation) && (
                                <div className="pt-2 mt-2 border-t border-white/10">
                                    {!sidebarCollapsed ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => toggleNavGroup('admin')}
                                                className="w-full flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300/90 hover:text-amber-200 hover:bg-white/5 transition-colors cursor-pointer"
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Shield className="size-3.5" />
                                                    <span>Administration</span>
                                                </span>
                                                {openNavGroups.admin ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                            </button>
                                            {openNavGroups.admin && (
                                                <div className="mt-0.5 ml-3 pl-2.5 border-l border-white/10 space-y-0.5">
                                                    {canAccessUserControl && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('user-access')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'user-access'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <ShieldCheck className="size-3.5 shrink-0" />
                                                            <span className="truncate">Users</span>
                                                        </button>
                                                    )}
                                                    {canAccessRoles && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('roles')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'roles'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Shield className="size-3.5 shrink-0" />
                                                            <span className="truncate">Roles</span>
                                                        </button>
                                                    )}
                                                    {canAccessPermissions && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('permissions')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'permissions'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Key className="size-3.5 shrink-0" />
                                                            <span className="truncate">Permissions</span>
                                                        </button>
                                                    )}
                                                    {canAccessLogs && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('logs')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'logs'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <ClipboardList className="size-3.5 shrink-0" />
                                                            <span className="truncate">Activity Logs</span>
                                                        </button>
                                                    )}
                                                    {canAccessAutomation && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('automation')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'automation'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Activity className="size-3.5 shrink-0" />
                                                            <span className="truncate">Automation &amp; Email</span>
                                                        </button>
                                                    )}
                                                    {canAccessSettings && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSelectPortal('settings')}
                                                            className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                                                activePortal === 'settings'
                                                                    ? 'bg-amber-400 text-slate-950 font-semibold'
                                                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                                            }`}
                                                        >
                                                            <Settings className="size-3.5 shrink-0" />
                                                            <span className="truncate">Settings</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="space-y-1">
                                            {canAccessUserControl && (
                                                <button type="button" title="Users" onClick={() => handleSelectPortal('user-access')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'user-access' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><ShieldCheck className="size-4" /></button>
                                            )}
                                            {canAccessRoles && (
                                                <button type="button" title="Roles" onClick={() => handleSelectPortal('roles')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'roles' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Shield className="size-4" /></button>
                                            )}
                                            {canAccessLogs && (
                                                <button type="button" title="Activity Logs" onClick={() => handleSelectPortal('logs')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'logs' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><ClipboardList className="size-4" /></button>
                                            )}
                                            {canAccessSettings && (
                                                <button type="button" title="Settings" onClick={() => handleSelectPortal('settings')} className={`w-full flex justify-center rounded-lg p-2 cursor-pointer ${activePortal === 'settings' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}><Settings className="size-4" /></button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Sidebar Bottom: Current Authenticated User Profile Card & Reset Database */}
                        <div className="p-3 border-t border-[#1a3153] space-y-2 bg-[#0c182b]/60">
                            {!sidebarCollapsed ? (
                                <>
                                    {/* Authenticated User Card (Profile & Logout) */}
                                    <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs">
                                        <div className="flex items-center gap-3">
                                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black text-sm shadow-sm">
                                                {userInitials}
                                            </div>
                                            <div className="overflow-hidden">
                                                <div className="font-bold text-xs text-white truncate">
                                                    {activeUser.name}
                                                </div>
                                                <div className="text-[11px] text-amber-300 font-medium truncate">
                                                    {activeUser.email}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                                            <span className={`inline-flex items-center gap-1 font-bold text-[10px] px-2 py-0.5 rounded-full ${
                                                activeUser.role === 'super_admin'
                                                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                                                    : activeUser.role === 'admin'
                                                    ? 'bg-indigo-400/20 text-indigo-300 border border-indigo-400/30'
                                                    : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                                            }`}>
                                                {activeUser.role === 'super_admin' ? 'Super Admin' : activeUser.role === 'admin' ? 'Parish Admin' : 'Parishioner'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={handleLogout}
                                                className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 transition-colors cursor-pointer"
                                            >
                                                <LogOut className="size-3" />
                                                <span>Sign Out</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Reset System Database button (Super Admin Only) */}
                                    {isSuperAdmin && (
                                        <button
                                            type="button"
                                            onClick={handleResetDefaults}
                                            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-white/5 bg-white/[0.03] py-1 px-2 text-[10px] font-medium text-slate-400 hover:text-amber-300 hover:bg-white/10 hover:border-amber-400/20 transition-all cursor-pointer"
                                            title="Reset system database to default settings"
                                        >
                                            <RefreshCw className="size-2.5 text-amber-400/80" />
                                            <span>Reset System Database</span>
                                        </button>
                                    )}
                                </>
                            ) : (
                                <div className="flex flex-col items-center gap-2 py-1">
                                    <div
                                        className="flex size-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 font-bold text-xs shadow-sm"
                                        title={`${activeUser.name} (${activeUser.role})`}
                                    >
                                        {userInitials}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="flex size-7 items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/20 transition-colors"
                                        title="Sign Out"
                                    >
                                        <LogOut className="size-3.5" />
                                    </button>
                                    {isSuperAdmin && (
                                        <button
                                            type="button"
                                            onClick={handleResetDefaults}
                                            className="flex size-7 items-center justify-center rounded-lg text-slate-400 hover:text-amber-300 hover:bg-white/10 transition-colors"
                                            title="Reset System Database"
                                        >
                                            <RefreshCw className="size-2.5" />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </aside>

                    {/* MAIN CONTENT AREA */}
                    <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#f6f8fc]">
                        {/* PORTAL 2: SANCTUARY REALTIME CHECKIN */}
                        {activePortal === 'checkin' && (
                            <RealtimeKiosk
                                masses={state.masses}
                                activeMassId={state.activeMassId}
                                setActiveMassId={handleSetActiveMass}
                                parishioners={state.parishioners}
                                attendances={state.attendances}
                                onCheckIn={handleCheckIn}
                                onDeleteAttendance={handleDeleteAttendance}
                                onUpdateAttendance={handleUpdateAttendance}
                                onExcuseAttendance={handleExcuseAttendance}
                                liturgicalSeason={currentSeason}
                                isParishioner={isParishioner}
                                linkedParishionerId={linkedParishioner?.id}
                                canCheckIn={!isParishioner && canAccessCheckin}
                                canDeleteAttendance={!isParishioner && canDeleteAttendance}
                                canEditAttendance={!isParishioner && canEditAttendance}
                                canExcuseAttendance={!isParishioner && canExcuseAttendance}
                            />
                        )}

                        {/* PORTAL 3: MASS SCHEDULES & ROSTERS */}
                        {activePortal === 'schedules' && (
                            <MassRoster
                                masses={state.masses}
                                parishioners={state.parishioners}
                                attendances={state.attendances}
                                onUpdateMass={handleUpdateMass}
                                onAddMass={handleAddMass}
                                onCompleteMass={handleCompleteMass}
                                onReopenMass={handleReopenMass}
                                onDeleteMass={handleDeleteMass}
                                isParishioner={isParishioner}
                                linkedParishionerId={linkedParishioner?.id}
                                canScheduleMass={canScheduleMass}
                                canCompleteMass={canCompleteMass}
                                canReopenMass={canReopenMass}
                                canDeleteMass={canDeleteMass}
                                canUpdateMassAssignments={canUpdateMassAssignments}
                            />
                        )}

                        {/* PORTAL 4: PARISHIONERS DIRECTORY & ID PASS */}
                        {activePortal === 'database' && (
                            <MembersDatabase
                                parishioners={state.parishioners}
                                onAddParishioner={handleAddParishioner}
                                onUpdateParishioner={handleUpdateParishioner}
                                onDeleteParishioner={handleDeleteParishioner}
                                onArchiveParishioner={handleArchiveParishioner}
                                onRestoreParishioner={handleRestoreParishioner}
                                canCreateParishioner={canCreateMember}
                                canEditParishioner={canEditMember}
                                canDeleteParishioner={canDeleteMember}
                                canArchiveParishioner={canArchiveMember}
                                canRestoreParishioner={canRestoreMember}
                                canViewParishioners={canAccessDatabase}
                                userPermissions={userPermissions}
                                isSuperAdmin={isSuperAdmin}
                                onRefreshState={syncState}
                            />
                        )}

                        {/* MODULE 2: HOUSEHOLD & FAMILY MANAGEMENT */}
                        {activePortal === 'households' && canAccessHouseholds && (
                            <HouseholdManagement
                                parishioners={state.parishioners}
                                canManage={canManageHouseholds}
                                onStateRefresh={syncState}
                            />
                        )}

                        {/* MODULE 8: ENHANCED MINISTRY MANAGEMENT */}
                        {activePortal === 'ministries' && canAccessMinistries && (
                            <MinistryManagement
                                parishioners={state.parishioners}
                                canManage={canManageMinistries}
                                onStateRefresh={syncState}
                            />
                        )}

                        {/* MODULE 3: PARISH ANNOUNCEMENT & INFORMATION CENTER */}
                        {activePortal === 'announcements' && canAccessAnnouncements && (
                            <AnnouncementCenter canManage={canManageAnnouncements} />
                        )}

                        {/* MODULE 4: PARISH APPOINTMENT MANAGEMENT */}
                        {activePortal === 'appointments' && canAccessAppointments && (
                            <AppointmentManagement
                                canManage={canManageAppointments}
                                defaultPhone={linkedParishioner?.phone}
                            />
                        )}

                        {/* MODULE 5: PARISH EVENTS & CALENDAR */}
                        {activePortal === 'events' && canAccessEvents && (
                            <ParishEvents canManage={canManageEvents} />
                        )}

                        {/* MODULE 10: PARISH REPORTS & ANALYTICS */}
                        {activePortal === 'analytics' && canAccessAnalytics && (
                            <ParishAnalytics />
                        )}

                        {/* PORTAL 5: PASTORAL REPORT & BULLETIN */}
                        {activePortal === 'reports' && (
                            <PastoralReport
                                masses={state.masses}
                                parishioners={state.parishioners}
                                attendances={state.attendances}
                                canExportReports={canExportReports}
                            />
                        )}

                        {/* PORTAL 6: RBAC ROLES MATRIX */}
                        {activePortal === 'roles' && canAccessRoles && (
                            <RbacRolesMatrix
                                roles={state.roles || []}
                                permissionsList={state.permissionsList || []}
                                state={state}
                                onStateChange={(newState) => {
                                    setState(newState);
                                    saveParishState(newState);
                                }}
                                season={currentSeason}
                            />
                        )}

                        {/* PORTAL 7: RBAC PERMISSIONS TABLE */}
                        {activePortal === 'permissions' && canAccessPermissions && (
                            <RbacPermissionsTable
                                permissionsList={state.permissionsList || []}
                                roles={state.roles || []}
                                state={state}
                                onStateChange={(newState) => {
                                    setState(newState);
                                    saveParishState(newState);
                                }}
                            />
                        )}

                        {/* PORTAL 8: RBAC USER ACCESS */}
                        {activePortal === 'user-access' && canAccessUserControl && (
                            <RbacUserAccess
                                users={state.rbacUsers || []}
                                roles={state.roles || []}
                                state={state}
                                onStateChange={(newState) => {
                                    setState(newState);
                                    saveParishState(newState);
                                }}
                            />
                        )}

                        {/* PORTAL 9: ACTIVITY LOGS */}
                        {activePortal === 'logs' && canAccessLogs && (
                            <ActivityLogs
                                logs={state.activityLogs || []}
                                season={currentSeason}
                            />
                        )}

                        {/* PORTAL 10: SYSTEM SETTINGS */}
                        {activePortal === 'settings' && canAccessSettings && (
                            <SystemSettings
                                settings={state.systemSettings}
                                state={state}
                                onStateChange={(newState) => {
                                    setState(newState);
                                    saveParishState(newState);
                                }}
                                canManageSettings={canAccessSettings}
                            />
                        )}

                        {/* PORTAL 11: AUTOMATION & EMAIL MANAGEMENT */}
                        {activePortal === 'automation' && canAccessAutomation && (
                            <AutomationManagement
                                canManage={canAccessAutomation}
                                userEmail={activeUser?.email}
                            />
                        )}

                        {/* PORTAL 1: DASHBOARD */}
                        {activePortal === 'dashboard' && (
                            <div className="space-y-6">
                                {/* Bespoke Marian-Navy Architectural Command Banner */}
                                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e1f3d] via-[#152d57] to-[#1d3e76] px-6 py-6 text-white shadow-[0_14px_38px_-18px_rgba(15,32,66,0.6)] border border-white/10">
                                    {/* Subtle Architectural Cathedral Arch Linework */}
                                    <svg
                                        aria-hidden="true"
                                        viewBox="0 0 600 220"
                                        fill="none"
                                        className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-60"
                                    >
                                        <path d="M360 220 V110 Q360 26 450 8 Q540 26 540 110 V220" stroke="rgba(251,191,36,0.22)" strokeWidth="1.2" />
                                        <path d="M390 220 V120 Q390 54 450 38 Q510 54 510 120 V220" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                                        <circle cx="450" cy="108" r="52" stroke="rgba(251,191,36,0.16)" strokeWidth="1" />
                                        <circle cx="450" cy="108" r="34" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="3 5" />
                                    </svg>
                                    <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />

                                    <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
                                        <div className="flex items-center gap-4 min-w-0">
                                            <div className="hidden sm:flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 border border-amber-300/35 p-1.5 backdrop-blur-xs shadow-inner">
                                                <ParishCrest size={42} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/35 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                                                        <span className="size-1.5 rounded-full bg-amber-300" />
                                                        {currentSeason}
                                                    </span>
                                                    <span className="inline-flex items-center rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
                                                        {displayRoleLabel}
                                                    </span>
                                                    {isParishioner && linkedParishioner && (
                                                        isMyEmailVerified ? (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 px-2.5 py-0.5 text-[10px] font-semibold">
                                                                <CheckCircle2 className="size-3" />
                                                                <span>Verified</span>
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 text-amber-100 border border-amber-300/40 px-2.5 py-0.5 text-[10px] font-semibold">
                                                                <ShieldAlert className="size-3" />
                                                                <span>Pending Verification</span>
                                                            </span>
                                                        )
                                                    )}
                                                </div>
                                                <h2 className="mt-1.5 text-xl sm:text-2xl font-bold font-serif tracking-tight text-white truncate">
                                                    Our Lady of Fatima Parish
                                                </h2>
                                                <p className="text-xs text-slate-300/90 mt-0.5 truncate">
                                                    {isParishioner && linkedParishioner ? (
                                                        <span>
                                                            {activeUser.name} &bull; {!linkedParishioner.ministry || linkedParishioner.ministry === 'None' ? 'General Parishioner' : linkedParishioner.ministry} &bull; {linkedParishioner.zone} ({linkedParishioner.gkk})
                                                        </span>
                                                    ) : (
                                                        <span>
                                                            {activeUser.name} &bull; {new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Quick Action Buttons */}
                                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                                            {isParishioner ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => setActivePortal('appointments')}
                                                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition-all cursor-pointer"
                                                    >
                                                        <CalendarCheck2 className="size-3.5" />
                                                        <span>Request Appointment</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setActivePortal('announcements')}
                                                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer backdrop-blur-xs"
                                                    >
                                                        <Megaphone className="size-3.5 text-amber-300" />
                                                        <span>Announcements</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setActivePortal('events')}
                                                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer backdrop-blur-xs"
                                                    >
                                                        <CalendarDays className="size-3.5 text-sky-300" />
                                                        <span>Parish Events</span>
                                                    </button>
                                                    {linkedParishioner && (
                                                        <button
                                                            type="button"
                                                            onClick={handleOpenEditProfile}
                                                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer backdrop-blur-xs"
                                                        >
                                                            <Edit2 className="size-3.5 text-emerald-300" />
                                                            <span>Edit Profile</span>
                                                        </button>
                                                    )}
                                                </>
                                            ) : (
                                                <>
                                                    {canAccessCheckin && (
                                                        <a
                                                            href="/kiosk"
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition-all"
                                                        >
                                                            <UserCheck className="size-3.5" />
                                                            <span>Entrance Kiosk</span>
                                                        </a>
                                                    )}
                                                    {canAccessDatabase && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setActivePortal('database')}
                                                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer backdrop-blur-xs"
                                                        >
                                                            <UserPlus className="size-3.5 text-sky-300" />
                                                            <span>Register Parishioner</span>
                                                        </button>
                                                    )}
                                                    {canAccessReports && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setActivePortal('reports')}
                                                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer backdrop-blur-xs"
                                                        >
                                                            <FileText className="size-3.5 text-emerald-300" />
                                                            <span>Weekly Bulletin</span>
                                                        </button>
                                                    )}
                                                    {canAccessRoles && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setActivePortal('roles')}
                                                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer"
                                                        >
                                                            <Shield className="size-3.5" />
                                                            <span>Manage Roles</span>
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {isParishioner ? (
                                    <>
                                        {/* Parishioner Account Email Verification Banner / 6-Digit Code Input */}
                                        {linkedParishioner && !isMyEmailVerified && (
                                            <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 p-5 sm:p-6 shadow-xs space-y-4">
                                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                                    <div className="flex items-start gap-3.5">
                                                        <div className="size-11 rounded-2xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                                                            <Mail className="size-5" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                                                                    <ShieldAlert className="size-3" />
                                                                    Not Verified
                                                                </span>
                                                                <h3 className="text-base font-black text-slate-900 font-serif">
                                                                    Verify Your Parishioner Email Address
                                                                </h3>
                                                            </div>
                                                            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                                                                To confirm that you truly own <strong className="text-slate-900">{linkedParishioner.email}</strong>, please check your email inbox (or Spam folder) for the <strong>6-digit verification code</strong> sent by Our Lady of Fatima Parish and enter it below.
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <form
                                                        onSubmit={handleVerifyOwnEmailCode}
                                                        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
                                                    >
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            autoComplete="one-time-code"
                                                            maxLength={6}
                                                            value={verificationCodeInput}
                                                            onChange={(e) =>
                                                                setVerificationCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                                                            }
                                                            placeholder="000000"
                                                            aria-label="6-Digit Verification Code"
                                                            className="w-full sm:w-40 rounded-xl border-2 border-amber-300 bg-white px-4 py-2.5 text-center font-mono text-lg font-black tracking-[0.3em] text-slate-900 placeholder:text-slate-300 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                                                        />
                                                        <button
                                                            type="submit"
                                                            disabled={isVerifyingOwnEmail || verificationCodeInput.length !== 6}
                                                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors cursor-pointer"
                                                        >
                                                            <MailCheck className="size-4" />
                                                            <span>{isVerifyingOwnEmail ? 'Verifying...' : 'Verify Account'}</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={handleResendOwnVerification}
                                                            disabled={isResendingOwnEmail}
                                                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-100/70 disabled:opacity-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 transition-colors cursor-pointer"
                                                        >
                                                            <Send className="size-3.5 text-amber-700" />
                                                            <span>{isResendingOwnEmail ? 'Sending...' : 'Resend Code'}</span>
                                                        </button>
                                                    </form>
                                                </div>

                                                {ownVerifyFeedback && (
                                                    <div
                                                        className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 border ${
                                                            ownVerifyFeedback.type === 'error'
                                                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                                                : ownVerifyFeedback.type === 'success'
                                                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                                                : 'bg-blue-50 text-blue-800 border-blue-200'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            {ownVerifyFeedback.type === 'error' ? (
                                                                <AlertTriangle className="size-4 shrink-0 text-rose-600" />
                                                            ) : (
                                                                <CheckCircle2 className="size-4 shrink-0 text-blue-600" />
                                                            )}
                                                            <span>{ownVerifyFeedback.message}</span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setOwnVerifyFeedback(null)}
                                                            className="opacity-60 hover:opacity-100 cursor-pointer"
                                                        >
                                                            <X className="size-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {linkedParishioner && isMyEmailVerified && ownVerifyFeedback?.type === 'success' && (
                                            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 flex items-center justify-between gap-3 text-emerald-900 shadow-2xs">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                                        <CheckCircle2 className="size-5" />
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-sm text-emerald-950">Email Ownership Confirmed!</div>
                                                        <div className="text-xs text-emerald-800">{ownVerifyFeedback.message}</div>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setOwnVerifyFeedback(null)}
                                                    className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                                >
                                                    <X className="size-4" />
                                                </button>
                                            </div>
                                        )}

                                        {/* Parishioner Personal KPI Cards */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                            {/* KPI 1: My Personal Punctuality Rate */}
                                            <div className={`rounded-2xl border p-5 shadow-xs relative overflow-hidden bg-white ${
                                                myPunctualityScore >= 80 ? 'border-emerald-200' : myPunctualityScore >= 60 ? 'border-amber-200' : 'border-rose-300'
                                            }`}>
                                                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                                                    <span className={`font-semibold uppercase tracking-wider text-[10px] ${
                                                        myPunctualityScore >= 80 ? 'text-emerald-800' : myPunctualityScore >= 60 ? 'text-amber-800' : 'text-rose-800'
                                                    }`}>
                                                        My Punctuality Rate
                                                    </span>
                                                    <span className={`rounded-md font-mono text-[10px] px-1.5 py-0.5 font-bold border ${
                                                        myPunctualityScore >= 80
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : myPunctualityScore >= 60
                                                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                                    }`}>
                                                        Personal
                                                    </span>
                                                </div>
                                                <div className="flex items-baseline gap-2">
                                                    <span className={`text-3xl font-black font-mono ${
                                                        myPunctualityScore >= 80 ? 'text-emerald-600' : myPunctualityScore >= 60 ? 'text-amber-600' : 'text-rose-600'
                                                    }`}>
                                                        {myPunctualityScore}%
                                                    </span>
                                                    <span className="text-xs text-slate-500 font-medium">
                                                        Sanctuary Arrival Score
                                                    </span>
                                                </div>
                                                <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                    <div
                                                        style={{ width: `${Math.min(myPunctualityScore, 100)}%` }}
                                                        className={`h-full rounded-full transition-all duration-500 ${
                                                            myPunctualityScore >= 80 ? 'bg-emerald-500' : myPunctualityScore >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                                                        }`}
                                                    />
                                                </div>
                                                <p className="text-[10px] text-slate-500 mt-2 font-mono flex items-center gap-1 flex-wrap">
                                                    <span>{myOnTimeAtt} On-Time &bull; {myGraceAtt} Grace &bull; {myLateAtt} Late</span>
                                                    {myAbsentAtt > 0 && (
                                                        <span className="text-rose-600 font-bold">&bull; {myAbsentAtt} Absent</span>
                                                    )}
                                                </p>
                                                {myAbsentAtt > 0 && (
                                                    <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-rose-50 border border-rose-200/80 p-1.5 text-[10px] font-semibold text-rose-700">
                                                        <AlertTriangle className="size-3 shrink-0 text-rose-600" />
                                                        <span>Rate down due to {myAbsentAtt} absent {myAbsentAtt === 1 ? 'duty' : 'duties'}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {/* KPI 2: My Total Verified Attendances */}
                                            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                                                    <span className="font-semibold uppercase tracking-wider text-[10px]">
                                                        My Attendances
                                                    </span>
                                                    <Clock className="size-4 text-blue-600" />
                                                </div>
                                                <div className="flex items-baseline gap-2">
                                                    <span className="text-3xl font-black text-slate-900 font-mono">
                                                        {myOnTimeAtt + myGraceAtt + myLateAtt}
                                                    </span>
                                                    <span className="text-xs text-slate-500 font-medium">
                                                        Masses Served
                                                    </span>
                                                </div>
                                                <div className="text-[10px] text-slate-400 mt-2 flex items-center justify-between">
                                                    <span>Verified in Sanctuary Ledger</span>
                                                    {myAbsentAtt > 0 && (
                                                        <span className="text-rose-700 font-bold bg-rose-50 px-1.5 py-0.2 rounded-sm border border-rose-200">
                                                            {myAbsentAtt} Absent
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* KPI 3: My Upcoming Assigned Masses */}
                                            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                                                    <span className="font-semibold uppercase tracking-wider text-[10px]">
                                                        My Assigned Duties
                                                    </span>
                                                    <Calendar className="size-4 text-amber-600" />
                                                </div>
                                                <div className="flex items-baseline gap-2">
                                                    <span className="text-3xl font-black text-slate-900 font-mono">
                                                        {myUpcomingAssignedCount}
                                                    </span>
                                                    <span className="text-xs text-slate-500 font-medium">
                                                        Upcoming Celebrations
                                                    </span>
                                                </div>
                                                <p className="text-[10px] text-slate-400 mt-2">
                                                    Scheduled on Liturgical Roster
                                                </p>
                                            </div>

                                            {/* KPI 4: My Ministry & Community */}
                                            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                                                    <span className="font-semibold uppercase tracking-wider text-[10px]">
                                                        Parish Membership
                                                    </span>
                                                    <ShieldCheck className="size-4 text-[#15284b]" />
                                                </div>
                                                <div className="flex items-baseline gap-2">
                                                    <span className="text-base font-black text-slate-900 truncate">
                                                        {!linkedParishioner?.ministry || linkedParishioner.ministry === 'None'
                                                            ? 'General Parishioner'
                                                            : linkedParishioner.ministry}
                                                    </span>
                                                </div>
                                                <p className="text-[10px] text-slate-500 mt-2 truncate">
                                                    {linkedParishioner?.zone || 'Zone 5'} &bull; {linkedParishioner?.gkk || 'Our Lady of Fatima'}
                                                    {linkedParishioner?.householdName ? ` • ${linkedParishioner.householdName}` : ''}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Parishioner Self-Service Community Quick Cards */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                            <button
                                                type="button"
                                                onClick={() => setActivePortal('announcements')}
                                                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-sky-300 hover:bg-sky-50/40 transition-all cursor-pointer shadow-2xs"
                                            >
                                                <div className="flex items-center gap-2 text-sky-700 font-bold text-xs mb-1">
                                                    <Megaphone className="size-4" />
                                                    <span>Parish Announcements</span>
                                                </div>
                                                <p className="text-[11px] text-slate-500">Latest Mass updates, feasts, and community bulletins.</p>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActivePortal('appointments')}
                                                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-300 hover:bg-emerald-50/40 transition-all cursor-pointer shadow-2xs"
                                            >
                                                <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs mb-1">
                                                    <CalendarCheck2 className="size-4" />
                                                    <span>Office Appointments</span>
                                                </div>
                                                <p className="text-[11px] text-slate-500">Book Baptism, Wedding, Blessings, or Certificates.</p>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActivePortal('events')}
                                                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-300 hover:bg-amber-50/40 transition-all cursor-pointer shadow-2xs"
                                            >
                                                <div className="flex items-center gap-2 text-amber-700 font-bold text-xs mb-1">
                                                    <CalendarDays className="size-4" />
                                                    <span>Mass &amp; Events Calendar</span>
                                                </div>
                                                <p className="text-[11px] text-slate-500">View parish schedules and register for activities.</p>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActivePortal('households')}
                                                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40 transition-all cursor-pointer shadow-2xs"
                                            >
                                                <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs mb-1">
                                                    <Home className="size-4" />
                                                    <span>My Household Info</span>
                                                </div>
                                                <p className="text-[11px] text-slate-500">
                                                    {linkedParishioner?.householdName
                                                        ? `Linked to ${linkedParishioner.householdName}`
                                                        : 'View your family census details & members.'}
                                                </p>
                                            </button>
                                        </div>

                                        {/* Main Grid for Parishioner: Assigned Masses + Identity / Protocol Card */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                            {/* Left 7 Cols: My Assigned Mass Celebrations */}
                                            <div className="lg:col-span-7 space-y-4">
                                                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <Calendar className="size-4 text-[#15284b]" />
                                                            <h3 className="font-bold text-slate-900 text-sm tracking-tight font-serif uppercase">
                                                                My Assigned Liturgical Duties
                                                            </h3>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <button
                                                                type="button"
                                                                onClick={() => setAssignedDutyTab('upcoming')}
                                                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                                                    assignedDutyTab === 'upcoming'
                                                                        ? 'bg-[#15284b] text-white shadow-2xs'
                                                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                                                }`}
                                                            >
                                                                Upcoming ({myUpcomingAssignedCount})
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setAssignedDutyTab('history')}
                                                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                                                    assignedDutyTab === 'history'
                                                                        ? 'bg-[#15284b] text-white shadow-2xs'
                                                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                                                }`}
                                                            >
                                                                Past History ({myPastAssignedMasses.length})
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setAssignedDutyTab('all')}
                                                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                                                    assignedDutyTab === 'all'
                                                                        ? 'bg-[#15284b] text-white shadow-2xs'
                                                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                                                }`}
                                                            >
                                                                All ({myAllAssignedMasses.length})
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setActivePortal('schedules')}
                                                                className="inline-flex items-center gap-1 text-xs font-bold text-[#15284b] hover:text-[#1d396a] cursor-pointer ml-1"
                                                                title="Open Liturgical Rosters"
                                                            >
                                                                <span>Roster</span>
                                                                <ArrowRight className="size-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {(() => {
                                                        const displayedDuties =
                                                            assignedDutyTab === 'upcoming'
                                                                ? myUpcomingAssignedMasses
                                                                : assignedDutyTab === 'history'
                                                                ? myPastAssignedMasses
                                                                : myAllAssignedMasses;

                                                        if (displayedDuties.length === 0) {
                                                            return (
                                                                <div className="text-center py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                                                                    <div className="mx-auto size-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-2.5">
                                                                        <Calendar className="size-5" />
                                                                    </div>
                                                                    <p className="text-xs font-bold text-slate-800">
                                                                        {assignedDutyTab === 'upcoming'
                                                                            ? 'No Upcoming Mass Duties Assigned'
                                                                            : assignedDutyTab === 'history'
                                                                            ? 'No Past Liturgical Duties Recorded'
                                                                            : 'No Liturgical Duties Assigned'}
                                                                    </p>
                                                                    <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                                                                        {assignedDutyTab === 'upcoming'
                                                                            ? 'You do not have scheduled ministry duties for active upcoming celebrations. Check the full parish schedule for upcoming Masses.'
                                                                            : 'All your past and upcoming liturgical duty assignments are tracked in this portal.'}
                                                                    </p>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setActivePortal('schedules')}
                                                                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15284b] text-white text-xs font-bold hover:bg-[#1d396a] shadow-2xs cursor-pointer"
                                                                    >
                                                                        <span>View All Parish Masses</span>
                                                                    </button>
                                                                </div>
                                                            );
                                                        }

                                                        return (
                                                            <div className="space-y-3">
                                                                {displayedDuties.map((m) => {
                                                                    const mySlot = m.slots.find((s) => linkedParishioner && s.assignedMemberIds.includes(linkedParishioner.id));
                                                                    const myAttendance = linkedParishioner ? state.attendances.find((a) => a.parishionerId === linkedParishioner.id && a.massId === m.id) : null;
                                                                    const isAbsent = myAttendance?.status === 'Absent';
                                                                    const hasCheckedIn = myAttendance && myAttendance.status !== 'Absent';
                                                                    const isUpcoming = !m.isCompleted && !isMassConcluded(m);

                                                                    return (
                                                                        <div
                                                                            key={m.id}
                                                                            className={`p-4 rounded-xl border bg-white transition-all shadow-2xs ${
                                                                                isAbsent
                                                                                    ? 'border-rose-300 bg-rose-50/20'
                                                                                    : hasCheckedIn
                                                                                    ? 'border-emerald-200'
                                                                                    : 'border-slate-200 hover:border-slate-300'
                                                                            }`}
                                                                        >
                                                                            <div className="flex items-start justify-between gap-3">
                                                                                <div>
                                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                                        <span className="rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-black px-1.5 py-0.2 text-[9px] uppercase tracking-wider">
                                                                                            {m.typeBadge || 'MASS'}
                                                                                        </span>
                                                                                        <span className="text-xs font-bold text-slate-900 font-serif">
                                                                                            {m.name}
                                                                                        </span>
                                                                                        {m.isCompleted && (
                                                                                            <span className="rounded-md bg-slate-100 text-slate-600 px-1.5 py-0.2 text-[9px] font-bold uppercase font-mono">
                                                                                                Concluded
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                    <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                                                                                        <span className="font-mono font-bold text-slate-700">{m.date} &bull; {m.time}</span>
                                                                                        <span>&bull; Presider: {m.presider}</span>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                                                                                    {hasCheckedIn ? (
                                                                                        <span className="rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold flex items-center gap-1">
                                                                                            <CheckCircle2 className="size-3" /> Checked-In ({myAttendance.status})
                                                                                        </span>
                                                                                    ) : isAbsent ? (
                                                                                        <span className="rounded-full bg-rose-100 text-rose-800 border border-rose-300 px-2.5 py-0.5 text-[10px] font-bold flex items-center gap-1">
                                                                                            <UserX className="size-3 text-rose-600" /> Absent
                                                                                        </span>
                                                                                    ) : (
                                                                                        <span className="rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold">
                                                                                            Scheduled Duty
                                                                                        </span>
                                                                                    )}

                                                                                    {/* Actions for upcoming duty */}
                                                                                    {isUpcoming && !hasCheckedIn && !isAbsent && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => handleOpenReportAbsenceModal(m, mySlot?.ministry)}
                                                                                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 px-2.5 py-1 text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
                                                                                            title="Report that you cannot attend this scheduled duty"
                                                                                        >
                                                                                            <UserX className="size-3 text-rose-600" />
                                                                                            <span>Can't Attend</span>
                                                                                        </button>
                                                                                    )}

                                                                                    {isUpcoming && isAbsent && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => handleRevokeAbsence(m.id)}
                                                                                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-amber-800 px-2.5 py-1 text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
                                                                                            title="Cancel absence report and restore duty schedule"
                                                                                        >
                                                                                            <RotateCcw className="size-3 text-amber-700" />
                                                                                            <span>Cancel Absence / I Can Attend</span>
                                                                                        </button>
                                                                                    )}
                                                                                </div>
                                                                            </div>

                                                                            {/* Absent details message */}
                                                                            {isAbsent && (
                                                                                <div className="mt-2.5 p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-900 flex items-start gap-1.5">
                                                                                    <AlertCircle className="size-3.5 text-rose-600 shrink-0 mt-0.5" />
                                                                                    <div className="flex-1">
                                                                                        <span className="font-bold">Recorded as Absent:</span> {myAttendance?.notes || 'Missed scheduled liturgical duty without verification.'}
                                                                                        <span className="font-medium text-rose-700 block text-[10px] mt-0.5">
                                                                                            Personal punctuality score has been reduced for this missed assignment.
                                                                                        </span>
                                                                                    </div>
                                                                                </div>
                                                                            )}

                                                                            {mySlot && (
                                                                                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                                                                                    <span className="text-[11px] text-slate-500">
                                                                                        Assigned Role: <strong className="text-slate-800">{mySlot.ministry}</strong>
                                                                                    </span>
                                                                                    <span className="text-[10px] text-slate-400 font-mono">
                                                                                        Liturgical Duty
                                                                                    </span>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        );
                                                    })()}
                                                </div>
                                            </div>

                                            {/* Right 5 Cols: Parishioner Verified Identity Card & Protocol */}
                                            <div className="lg:col-span-5 space-y-4">
                                                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                                                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                                        <div className="flex items-center gap-2">
                                                            {isMyEmailVerified ? (
                                                                <ShieldCheck className="size-4 text-emerald-600" />
                                                            ) : (
                                                                <ShieldAlert className="size-4 text-rose-600" />
                                                            )}
                                                            <h3 className="font-bold text-slate-900 text-sm tracking-tight font-serif uppercase">
                                                                {isMyEmailVerified ? 'Verified Sanctuary Identity' : 'Sanctuary Identity'}
                                                            </h3>
                                                        </div>
                                                        {isMyEmailVerified ? (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold">
                                                                <CheckCircle2 className="size-3" />
                                                                Verified
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold">
                                                                <ShieldAlert className="size-3" />
                                                                Not Verified
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="p-4 rounded-2xl border border-[#15284b]/20 bg-blue-50/40 space-y-3">
                                                        <div className="flex items-center gap-3.5">
                                                            <div className="size-12 rounded-2xl bg-[#15284b] text-white flex items-center justify-center font-black text-sm shadow-md">
                                                                {userInitials}
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-bold text-sm text-slate-900 truncate">
                                                                        {activeUser.name}
                                                                    </span>
                                                                    <span className="rounded-md bg-amber-400 text-slate-950 font-black px-1.5 py-0.5 text-[9px] uppercase shrink-0">
                                                                        PARISHIONER
                                                                    </span>
                                                                </div>
                                                                <div className="text-xs font-semibold text-slate-600 truncate mt-0.5">
                                                                    {linkedParishioner?.ministry || 'Liturgical Minister'}
                                                                </div>
                                                                <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                                                                    {activeUser.email}
                                                                </div>
                                                                <div className="mt-1">
                                                                    {isMyEmailVerified ? (
                                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                                                                            <CheckCircle2 className="size-3 text-emerald-600" />
                                                                            Email verified
                                                                            {linkedParishioner?.emailVerifiedAt
                                                                                ? ` • ${new Date(linkedParishioner.emailVerifiedAt).toLocaleDateString()}`
                                                                                : ''}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700">
                                                                            <AlertTriangle className="size-3 text-rose-600" />
                                                                            Pending email code verification
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="border-t border-blue-100 pt-3 grid grid-cols-2 gap-2 text-[11px]">
                                                            <div className="bg-white/90 rounded-xl p-2.5 border border-blue-100/70">
                                                                <div className="text-slate-400 text-[10px] uppercase font-bold">Community Zone</div>
                                                                <div className="font-bold text-slate-800">{linkedParishioner?.zone || 'Zone 5'}</div>
                                                            </div>
                                                            <div className="bg-white/90 rounded-xl p-2.5 border border-blue-100/70">
                                                                <div className="text-slate-400 text-[10px] uppercase font-bold">Sanctuary PIN</div>
                                                                <div className="font-bold text-[#15284b] font-mono tracking-widest">{activeUser.pin ? '••••' : 'Set'}</div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Sanctuary Usher Protocol Notice */}
                                                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 space-y-2">
                                                        <div className="font-bold flex items-center gap-1.5 text-amber-950">
                                                            <AlertCircle className="size-4 text-amber-700 shrink-0" />
                                                            <span>Sanctuary Check-In Protocol</span>
                                                        </div>
                                                        <p className="text-[11px] text-amber-800/90 leading-relaxed">
                                                            For liturgical order, attendance verification is conducted exclusively by authorized Ushers and Administrators at the Altar entrance. Your punctuality rate updates automatically upon check-in.
                                                        </p>
                                                        <button
                                                            type="button"
                                                            onClick={() => setActivePortal('checkin')}
                                                            className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100/60 font-bold text-xs transition-colors shadow-2xs cursor-pointer"
                                                        >
                                                            <Clock className="size-3.5 text-amber-700" />
                                                            <span>View My Attendance Ledger</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        {/* 4 Bespoke Visual KPI Cards with Radial Gauges & Live Micro-Charts */}
                                        {(() => {
                                            const verifiedCount = state.parishioners.filter((p) => p.emailVerificationStatus === 'verified').length;
                                            const verifiedPct = state.parishioners.length > 0 ? Math.round((verifiedCount / state.parishioners.length) * 100) : 0;
                                            const zoneStats = ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5'].map((z) => ({
                                                zone: z,
                                                count: state.parishioners.filter((p) => p.zone === z).length,
                                            }));
                                            const maxZoneCount = Math.max(...zoneStats.map((z) => z.count), 1);
                                            const recentCheckIns = [...state.attendances].slice(0, 5);
                                            const ringRadius = 22;
                                            const ringCircumference = 2 * Math.PI * ringRadius;
                                            const readinessOffset = ringCircumference - (Math.min(dutyReadinessPercent, 100) / 100) * ringCircumference;
                                            const punctualityOffset = ringCircumference - (Math.min(punctualityScore, 100) / 100) * ringCircumference;

                                            return (
                                                <>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                                                        {/* KPI 1: Duty Readiness Radial Gauge */}
                                                        <div className="parish-card-interactive p-5 relative overflow-hidden">
                                                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#15284b] to-indigo-500" />
                                                            <div className="flex items-center justify-between gap-3">
                                                                <div>
                                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                                        Duty Readiness
                                                                    </div>
                                                                    <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                                                        {checkedInMinistersCount}
                                                                        <span className="text-sm font-medium text-slate-400"> / {totalRequiredMinisters}</span>
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-500 mt-1">
                                                                        {activeMass ? activeMass.name : 'No active Mass'}
                                                                    </div>
                                                                </div>
                                                                <div className="relative size-14 shrink-0 flex items-center justify-center">
                                                                    <svg className="size-14 -rotate-90" viewBox="0 0 56 56">
                                                                        <circle cx="28" cy="28" r={ringRadius} fill="none" stroke="#e2e8f0" strokeWidth="5" />
                                                                        <circle
                                                                            cx="28"
                                                                            cy="28"
                                                                            r={ringRadius}
                                                                            fill="none"
                                                                            stroke="#1e3a8a"
                                                                            strokeWidth="5"
                                                                            strokeLinecap="round"
                                                                            strokeDasharray={ringCircumference}
                                                                            strokeDashoffset={readinessOffset}
                                                                        />
                                                                    </svg>
                                                                    <span className="absolute text-[11px] font-bold text-slate-900 tabular-nums">
                                                                        {dutyReadinessPercent}%
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* KPI 2: Punctuality Index Radial Gauge */}
                                                        <div className="parish-card-interactive p-5 relative overflow-hidden">
                                                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
                                                            <div className="flex items-center justify-between gap-3">
                                                                <div>
                                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                                        Punctuality Index
                                                                    </div>
                                                                    <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                                                                        {onTimeAtt}
                                                                        <span className="text-sm font-medium text-slate-400"> / {totalAtt}</span>
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-500 mt-1">
                                                                        On-time sanctuary arrivals
                                                                    </div>
                                                                </div>
                                                                <div className="relative size-14 shrink-0 flex items-center justify-center">
                                                                    <svg className="size-14 -rotate-90" viewBox="0 0 56 56">
                                                                        <circle cx="28" cy="28" r={ringRadius} fill="none" stroke="#e2e8f0" strokeWidth="5" />
                                                                        <circle
                                                                            cx="28"
                                                                            cy="28"
                                                                            r={ringRadius}
                                                                            fill="none"
                                                                            stroke="#059669"
                                                                            strokeWidth="5"
                                                                            strokeLinecap="round"
                                                                            strokeDasharray={ringCircumference}
                                                                            strokeDashoffset={punctualityOffset}
                                                                        />
                                                                    </svg>
                                                                    <span className="absolute text-[11px] font-bold text-emerald-700 tabular-nums">
                                                                        {punctualityScore}%
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* KPI 3: Parishioner Registry with Email Verification Health Bar */}
                                                        <div
                                                            onClick={() => canAccessDatabase && setActivePortal('database')}
                                                            className={`parish-card-interactive p-5 relative overflow-hidden ${canAccessDatabase ? 'cursor-pointer' : ''}`}
                                                        >
                                                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 to-amber-300" />
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div>
                                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                                        Parishioner Registry
                                                                    </div>
                                                                    <div className="mt-1.5 flex items-baseline gap-2">
                                                                        <span className="text-2xl font-bold text-slate-900 tabular-nums">
                                                                            {state.parishioners.length}
                                                                        </span>
                                                                        <span className="text-xs text-slate-500">members</span>
                                                                    </div>
                                                                </div>
                                                                <span className="rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 px-2 py-0.5 text-[10px] font-semibold">
                                                                    {verifiedPct}% verified
                                                                </span>
                                                            </div>
                                                            <div className="mt-3 space-y-1">
                                                                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                                    <div
                                                                        style={{ width: `${verifiedPct}%` }}
                                                                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-500"
                                                                    />
                                                                </div>
                                                                <div className="flex items-center justify-between text-[10px] text-slate-500">
                                                                    <span>{verifiedCount} verified</span>
                                                                    <span>{state.parishioners.length - verifiedCount} pending</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* KPI 4: Pastoral Territory with Live 5-Zone Sparkline */}
                                                        <div className="parish-card-interactive p-5 relative overflow-hidden">
                                                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-sky-500 to-indigo-500" />
                                                            <div className="flex items-end justify-between gap-3">
                                                                <div>
                                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                                        Pastoral Territory
                                                                    </div>
                                                                    <div className="mt-1.5 flex items-baseline gap-1.5">
                                                                        <span className="text-2xl font-bold text-slate-900 tabular-nums">5 Zones</span>
                                                                        <span className="text-xs text-slate-500">24 GKKs</span>
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-500 mt-1">Diocese of Digos</div>
                                                                </div>
                                                                {/* Mini 5-Zone Bar Sparkline */}
                                                                <div className="flex items-end gap-1.5 h-11 pt-1" title="Parishioners per Zone (Zones 1-5)">
                                                                    {zoneStats.map((z) => {
                                                                        const hPct = Math.max(18, Math.round((z.count / maxZoneCount) * 100));
                                                                        return (
                                                                            <div key={z.zone} className="flex flex-col items-center gap-0.5 h-full justify-end">
                                                                                <div
                                                                                    style={{ height: `${hPct}%` }}
                                                                                    className="w-2.5 rounded-t-sm bg-gradient-to-t from-[#15284b] to-sky-400"
                                                                                    title={`${z.zone}: ${z.count} parishioners`}
                                                                                />
                                                                                <span className="text-[8px] font-mono text-slate-400">
                                                                                    {z.zone.replace('Zone ', 'Z')}
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Asymmetric Data-Rich Bento Grid */}
                                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                                        {/* LEFT 7 COLS: Active Mass Readiness Board + Pastoral Zone Breakdown */}
                                                        <div className="lg:col-span-7 space-y-6">
                                                            {!activeMass ? (
                                                                <div className="parish-card border-dashed p-10 text-center">
                                                                    <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-3 border border-amber-200/70">
                                                                        <Calendar className="size-6" />
                                                                    </div>
                                                                    <h3 className="font-semibold text-slate-900 text-sm">
                                                                        No Active Mass Schedule
                                                                    </h3>
                                                                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                                                                        Schedule an upcoming Mass to monitor ministry assignments and check-ins.
                                                                    </p>
                                                                    <div className="mt-5 flex items-center justify-center">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('schedules')}
                                                                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d396a] shadow-xs cursor-pointer transition-colors"
                                                                        >
                                                                            <Plus className="size-3.5 text-amber-300" />
                                                                            <span>Schedule Mass</span>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="parish-card overflow-hidden">
                                                                    {/* Dark Slate Mass Celebration Sub-Header */}
                                                                    <div className="bg-slate-900 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                        <div>
                                                                            <div className="flex items-center gap-2">
                                                                                <span className="size-2 rounded-full bg-amber-400" />
                                                                                <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-300">
                                                                                    Active Mass Readiness
                                                                                </span>
                                                                            </div>
                                                                            <h3 className="font-serif font-bold text-base text-white mt-0.5">
                                                                                {activeMass.name}
                                                                            </h3>
                                                                            <p className="text-xs text-slate-300 mt-0.5">
                                                                                {activeMass.date} &bull; {activeMass.time} &bull; {activeMass.presider}
                                                                            </p>
                                                                        </div>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('schedules')}
                                                                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer self-start sm:self-center shrink-0"
                                                                        >
                                                                            <span>Manage Roster</span>
                                                                            <ArrowRight className="size-3.5" />
                                                                        </button>
                                                                    </div>

                                                                    {/* 2-Column Compact Ministry Readiness Grid */}
                                                                    <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                        {activeMass.slots.map((slot) => {
                                                                            const assignedMembers = state.parishioners.filter((p) =>
                                                                                slot.assignedMemberIds.includes(p.id)
                                                                            );
                                                                            const checkedInCount = assignedMembers.filter((m) =>
                                                                                state.attendances.some(
                                                                                    (a) => a.parishionerId === m.id && a.massId === activeMass.id
                                                                                )
                                                                            ).length;
                                                                            const pct = slot.requiredCount > 0 ? Math.min(100, Math.round((checkedInCount / slot.requiredCount) * 100)) : 0;
                                                                            const isFull = checkedInCount >= slot.requiredCount;

                                                                            return (
                                                                                <div
                                                                                    key={slot.ministry}
                                                                                    onClick={() => setSelectedRadarMinistry(slot.ministry)}
                                                                                    className="cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/40 hover:bg-white hover:border-[#15284b]/35 hover:shadow-xs p-3.5 transition-all space-y-2"
                                                                                >
                                                                                    <div className="flex items-start justify-between gap-2">
                                                                                        <div className="min-w-0">
                                                                                            <div className="text-xs font-semibold text-slate-900 truncate">
                                                                                                {slot.ministry}
                                                                                            </div>
                                                                                            <div className="text-[11px] text-slate-500">
                                                                                                {slot.assignedMemberIds.length} assigned
                                                                                            </div>
                                                                                        </div>
                                                                                        <span
                                                                                            className={`rounded-lg px-2 py-0.5 text-[10px] font-bold font-mono shrink-0 ${
                                                                                                isFull
                                                                                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                                                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                                                                            }`}
                                                                                        >
                                                                                            {checkedInCount}/{slot.requiredCount}
                                                                                        </span>
                                                                                    </div>
                                                                                    <div className="h-1.5 w-full rounded-full bg-slate-200/70 overflow-hidden">
                                                                                        <div
                                                                                            style={{ width: `${pct}%` }}
                                                                                            className={`h-full rounded-full transition-all duration-300 ${
                                                                                                isFull ? 'bg-emerald-500' : 'bg-[#15284b]'
                                                                                            }`}
                                                                                        />
                                                                                    </div>
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* Live Parishioners by Pastoral Zone Chart */}
                                                            <div className="parish-card p-5 space-y-4">
                                                                <div className="flex items-center justify-between">
                                                                    <div>
                                                                        <h3 className="text-sm font-semibold text-slate-900">
                                                                            Parishioners by Pastoral Zone
                                                                        </h3>
                                                                        <p className="text-xs text-slate-500">
                                                                            Live distribution across Zones 1 to 5
                                                                        </p>
                                                                    </div>
                                                                    {canAccessAnalytics && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('analytics')}
                                                                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#15284b] hover:underline cursor-pointer"
                                                                        >
                                                                            <span>Full Analytics</span>
                                                                            <ArrowRight className="size-3.5" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                <div className="space-y-3">
                                                                    {zoneStats.map((z) => {
                                                                        const share = state.parishioners.length > 0 ? Math.round((z.count / state.parishioners.length) * 100) : 0;
                                                                        const barWidth = Math.max(z.count > 0 ? 6 : 0, Math.round((z.count / maxZoneCount) * 100));
                                                                        return (
                                                                            <div key={z.zone} className="space-y-1">
                                                                                <div className="flex items-center justify-between text-xs">
                                                                                    <span className="font-semibold text-slate-700">{z.zone}</span>
                                                                                    <span className="font-mono text-slate-600">
                                                                                        <strong className="text-slate-900">{z.count}</strong> ({share}%)
                                                                                    </span>
                                                                                </div>
                                                                                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                                                                    <div
                                                                                        style={{ width: `${barWidth}%` }}
                                                                                        className="h-full rounded-full bg-gradient-to-r from-[#15284b] to-sky-500 transition-all duration-500"
                                                                                    />
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* RIGHT 5 COLS: Recent Sanctuary Check-Ins + Parish Office Card */}
                                                        <div className="lg:col-span-5 space-y-6">
                                                            {/* Live Recent Attendance Activity */}
                                                            <div className="parish-card p-5 space-y-4">
                                                                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                                                    <div>
                                                                        <h3 className="text-sm font-semibold text-slate-900">
                                                                            Recent Attendance Activity
                                                                        </h3>
                                                                        <p className="text-xs text-slate-500">
                                                                            Latest recorded check-ins
                                                                        </p>
                                                                    </div>
                                                                    {canAccessCheckin && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('checkin')}
                                                                            className="text-xs font-semibold text-[#15284b] hover:underline cursor-pointer"
                                                                        >
                                                                            Open Check-In
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                {recentCheckIns.length === 0 ? (
                                                                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-xs text-slate-500">
                                                                        No check-in records logged yet.
                                                                    </div>
                                                                ) : (
                                                                    <div className="divide-y divide-slate-100">
                                                                        {recentCheckIns.map((rec) => {
                                                                            const initials = rec.parishionerName
                                                                                .split(' ')
                                                                                .map((w) => w[0])
                                                                                .join('')
                                                                                .slice(0, 2)
                                                                                .toUpperCase();
                                                                            const statusStyle =
                                                                                rec.status === 'On-Time'
                                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                                    : rec.status === 'Grace Period'
                                                                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                                                    : rec.status === 'Excused'
                                                                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                                                    : 'bg-rose-50 text-rose-700 border-rose-200';
                                                                            return (
                                                                                <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                                                                                    <div className="flex items-center gap-3 min-w-0">
                                                                                        <div className="size-8 rounded-full bg-[#15284b]/10 text-[#15284b] font-bold text-[11px] flex items-center justify-center shrink-0">
                                                                                            {initials}
                                                                                        </div>
                                                                                        <div className="min-w-0">
                                                                                            <div className="text-xs font-semibold text-slate-900 truncate">
                                                                                                {rec.parishionerName}
                                                                                            </div>
                                                                                            <div className="text-[11px] text-slate-500 truncate">
                                                                                                {rec.ministry} &bull; {rec.checkInTime}
                                                                                            </div>
                                                                                        </div>
                                                                                    </div>
                                                                                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold shrink-0 ${statusStyle}`}>
                                                                                        {rec.status}
                                                                                    </span>
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Warm Ivory & Navy Parish Office Card */}
                                                            <div className="rounded-2xl border border-amber-200/70 bg-gradient-to-br from-[#fdfbf7] via-white to-amber-50/40 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] space-y-4">
                                                                <div className="flex items-center justify-between">
                                                                    <div>
                                                                        <h3 className="text-sm font-semibold text-slate-900">
                                                                            Parish Office
                                                                        </h3>
                                                                        <p className="text-xs text-slate-500">
                                                                            Active leadership &amp; quick services
                                                                        </p>
                                                                    </div>
                                                                    {canManageLiturgicalSeason && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setShowSeasonModal(true)}
                                                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#15284b] hover:bg-[#1d396a] text-amber-200 px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                                                                        >
                                                                            <span className="size-1.5 rounded-full bg-amber-300" />
                                                                            <span>{currentSeason}</span>
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                <div className="rounded-xl bg-white border border-slate-200/80 p-3.5 flex items-center gap-3">
                                                                    <div className="size-11 rounded-xl bg-gradient-to-br from-[#15284b] to-[#23437a] text-amber-300 flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                                                                        {currentAdmin.initials}
                                                                    </div>
                                                                    <div className="min-w-0 flex-1">
                                                                        <div className="text-xs font-bold text-slate-900 truncate">
                                                                            {currentAdmin.name}
                                                                        </div>
                                                                        <div className="text-[11px] font-medium text-amber-700 truncate">
                                                                            {currentAdmin.title}
                                                                        </div>
                                                                        <div className="text-[10px] text-slate-500 font-mono truncate">
                                                                            {activeUser.email}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div className="grid grid-cols-2 gap-2">
                                                                    {canAccessAnnouncements && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('announcements')}
                                                                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white hover:border-sky-300 hover:bg-sky-50/40 px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                                                                        >
                                                                            <Megaphone className="size-3.5 text-sky-600 shrink-0" />
                                                                            <span className="truncate">Announcements</span>
                                                                        </button>
                                                                    )}
                                                                    {canAccessAppointments && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('appointments')}
                                                                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white hover:border-emerald-300 hover:bg-emerald-50/40 px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                                                                        >
                                                                            <CalendarCheck2 className="size-3.5 text-emerald-600 shrink-0" />
                                                                            <span className="truncate">Appointments</span>
                                                                        </button>
                                                                    )}
                                                                    {canAccessEvents && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('events')}
                                                                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white hover:border-amber-300 hover:bg-amber-50/40 px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                                                                        >
                                                                            <CalendarDays className="size-3.5 text-amber-600 shrink-0" />
                                                                            <span className="truncate">Events</span>
                                                                        </button>
                                                                    )}
                                                                    {canAccessHouseholds && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setActivePortal('households')}
                                                                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white hover:border-indigo-300 hover:bg-indigo-50/40 px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                                                                        >
                                                                            <Home className="size-3.5 text-indigo-600 shrink-0" />
                                                                            <span className="truncate">Households</span>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </>
                                            );
                                        })()}
                                    </>
                                )}
                            </div>
                        )}
                    </main>
                </div>
            </div>

            {/* Liturgical Season Selector Modal */}
            {showSeasonModal && canManageLiturgicalSeason && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-slate-200">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <div className="flex items-center gap-2">
                                    <div className="rounded-lg bg-amber-100 p-1.5 text-amber-800">
                                        <Calendar className="size-4" />
                                    </div>
                                    <h3 className="font-bold text-slate-900 text-base font-serif">
                                        Select Liturgical Season &amp; Color Theme
                                    </h3>
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                    Changes system vestment colors and liturgical banner across all admin dashboards, kiosks, and login portals. Persisted in MySQL.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowSeasonModal(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 transition-colors"
                            >
                                <X className="size-5" />
                            </button>
                        </div>

                        {/* 7 Liturgical Seasons Grid with Rich Seasonal Artwork */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                            {ALL_LITURGICAL_SEASONS.map((seasonKey) => {
                                const s = LITURGICAL_THEMES[seasonKey];
                                const isCurrent = currentSeason === seasonKey;
                                return (
                                    <button
                                        key={seasonKey}
                                        type="button"
                                        onClick={() => handleChangeLiturgicalSeason(seasonKey)}
                                        className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden flex flex-col justify-between group cursor-pointer ${
                                            isCurrent
                                                ? 'ring-2 ring-amber-400 border-amber-400 shadow-md bg-amber-50/30'
                                                : 'border-slate-200 hover:border-slate-400 hover:bg-slate-50/80'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2.5">
                                                <div
                                                    className="size-11 rounded-xl flex items-center justify-center text-xl shadow-xs shrink-0 border border-white/20"
                                                    style={{ backgroundColor: s.primaryHex, color: '#ffffff' }}
                                                >
                                                    {seasonKey === 'Christmas' && <BethlehemStarSvg size={28} className="animate-pulse" />}
                                                    {seasonKey === 'Holy Week' && <CrownOfThornsCrossSvg size={26} />}
                                                    {seasonKey === 'Lent' && <CrownOfThornsCrossSvg size={24} />}
                                                    {seasonKey === 'Easter' && <EasterLilySvg size={26} />}
                                                    {seasonKey === 'Pentecost' && <PentecostDoveSvg size={26} />}
                                                    {seasonKey === 'Advent' && <AdventWreathSvg size={26} />}
                                                    {seasonKey === 'Ordinary Time' && <ChiRhoWheatSvg size={26} />}
                                                </div>
                                                <div>
                                                    <h4 className="font-serif font-bold text-sm text-slate-900 leading-snug">
                                                        {s.name}
                                                    </h4>
                                                    <div className="inline-flex items-center gap-1.5 mt-0.5">
                                                        <span className="size-2 rounded-full" style={{ backgroundColor: s.primaryHex }}></span>
                                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                                                            Color: {s.colorName}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {isCurrent && (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full shrink-0">
                                                    <CheckCircle2 className="size-3 text-emerald-600" /> Active Now
                                                </span>
                                            )}
                                        </div>

                                        <p className="text-[11px] text-slate-500 mt-2.5 line-clamp-2 leading-relaxed">
                                            {s.meaning}
                                        </p>

                                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                                            <span className="font-serif italic truncate max-w-[200px]">{s.scriptureMotto}</span>
                                            <span className="text-amber-700 font-bold group-hover:translate-x-0.5 transition-transform">Apply &rarr;</span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex justify-between items-center pt-3 border-t border-slate-100 text-xs text-slate-500">
                            <span className="text-[11px] italic text-slate-400">
                                Official Catholic Liturgical Seasons per Roman Missal &amp; CBCP
                            </span>
                            <button
                                type="button"
                                onClick={() => setShowSeasonModal(false)}
                                className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Ministry Assigned Members Inspect Modal */}
            {selectedRadarMinistry && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-sm">
                                    {selectedRadarMinistry} Roster Status
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                    {activeMass ? `${activeMass.name} • ${activeMass.time}` : 'No active mass'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRadarMinistry(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        <div className="space-y-2 max-h-64 overflow-y-auto">
                            {(() => {
                                const slot = activeMass?.slots.find((s) => s.ministry === selectedRadarMinistry);
                                if (!slot || slot.assignedMemberIds.length === 0) {
                                    return (
                                        <p className="text-xs text-slate-400 italic text-center py-4">
                                            No ministers currently assigned. Go to Mass Schedules to assign.
                                        </p>
                                    );
                                }

                                return slot.assignedMemberIds.map((id) => {
                                    const member = state.parishioners.find((p) => p.id === id);
                                    if (!member) return null;
                                    const isPresent = state.attendances.some(
                                        (a) => a.parishionerId === member.id && a.massId === activeMass?.id
                                    );

                                    return (
                                        <div
                                            key={member.id}
                                            className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                                        >
                                            <div>
                                                <div className="font-bold text-xs text-slate-900">{member.name}</div>
                                                <div className="text-[10px] text-slate-500">{member.zone} &bull; {member.gkk} &bull; {member.phone}</div>
                                            </div>

                                            {isPresent ? (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                                    <CheckCircle2 className="size-3" /> Present
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        handleCheckIn({
                                                            parishionerId: member.id,
                                                            parishionerName: member.name,
                                                            memberId: member.memberId,
                                                            zone: member.zone,
                                                            gkk: member.gkk,
                                                            ministry: member.ministry,
                                                            massId: activeMass.id,
                                                            massName: activeMass.name,
                                                            checkInTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                                                            date: new Date().toISOString().split('T')[0],
                                                            status: 'On-Time',
                                                            method: 'Admin Manual',
                                                        });
                                                        playSanctuaryChime();
                                                    }}
                                                    className="rounded-lg bg-[#15284b] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#1d396a]"
                                                >
                                                    Check In Now
                                                </button>
                                            )}
                                        </div>
                                    );
                                });
                            })()}
                        </div>

                        <div className="flex justify-end pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setSelectedRadarMinistry(null)}
                                className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Parishioner Declare Absence Modal */}
            {reportingAbsenceMass && linkedParishioner && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 border border-slate-200">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2.5">
                                <div className="size-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200">
                                    <UserX className="size-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-sm font-serif">
                                        Declare Inability to Attend
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                        Liturgical Duty Notice
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setReportingAbsenceMass(null)}
                                className="size-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5 text-xs">
                            <div className="flex justify-between items-center">
                                <span className="text-slate-500">Celebration:</span>
                                <span className="font-bold text-slate-800">{reportingAbsenceMass.mass.name}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-slate-500">Schedule:</span>
                                <span className="font-mono font-medium text-slate-700">{reportingAbsenceMass.mass.date} &bull; {reportingAbsenceMass.mass.time}</span>
                            </div>
                            {reportingAbsenceMass.ministry && (
                                <div className="flex justify-between items-center">
                                    <span className="text-slate-500">Assigned Ministry:</span>
                                    <span className="font-bold text-[#15284b]">{reportingAbsenceMass.ministry}</span>
                                </div>
                            )}
                        </div>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Primary Reason
                                </label>
                                <select
                                    value={absenceReason}
                                    onChange={(e) => setAbsenceReason(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#15284b] focus:outline-hidden"
                                >
                                    <option value="Medical / Illness">Medical / Illness</option>
                                    <option value="Family Emergency">Family Emergency</option>
                                    <option value="Work / School Conflict">Work / School Conflict</option>
                                    <option value="Travel / Out of Town">Travel / Out of Town</option>
                                    <option value="Transportation Issue">Transportation Issue</option>
                                    <option value="Other Personal Reason">Other Personal Reason</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Additional Notes / Explanation (Optional)
                                </label>
                                <textarea
                                    value={absenceNotes}
                                    onChange={(e) => setAbsenceNotes(e.target.value)}
                                    placeholder="Provide additional details or context for the Liturgy Ministry Head..."
                                    rows={3}
                                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-[#15284b] focus:outline-hidden"
                                />
                            </div>

                            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
                                <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold leading-tight">Notice on Punctuality &amp; Attendance Rate</p>
                                    <p className="text-[10px] text-amber-800 mt-0.5">
                                        Recording an absence for an assigned duty will reflect in your attendance dashboard and adjust your punctuality metrics. You may cancel this notice before mass if your availability changes.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setReportingAbsenceMass(null)}
                                className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isSubmittingAbsence}
                                onClick={handleConfirmReportAbsence}
                                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                            >
                                <UserX className="size-3.5" />
                                <span>{isSubmittingAbsence ? 'Recording...' : 'Confirm Cannot Attend'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Parishioner Self-Service Edit My Profile Modal (Module 6 & RA 10173) */}
            {showEditProfileModal && linkedParishioner && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-slate-200">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base font-serif">Update My Personal Profile</h3>
                                <p className="text-xs text-slate-500">
                                    Keep your parishioner contact &amp; residential information up to date
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowEditProfileModal(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        {profileFeedback && (
                            <div
                                className={`rounded-xl p-3 text-xs font-semibold border ${
                                    profileFeedback.type === 'success'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-rose-50 border-rose-200 text-rose-800'
                                }`}
                            >
                                {profileFeedback.message}
                            </div>
                        )}

                        <form onSubmit={handleSaveOwnProfile} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="parish-label">Contact Number</label>
                                    <input
                                        type="tel"
                                        inputMode="numeric"
                                        maxLength={11}
                                        value={profilePhone}
                                        onChange={(e) => setProfilePhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                                        placeholder="09171234567"
                                        className="parish-input font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="parish-label">Date of Birth</label>
                                    <input
                                        type="date"
                                        min="1900-01-01"
                                        max={todayIsoDate()}
                                        value={profileDob}
                                        onChange={(e) => setProfileDob(e.target.value)}
                                        className="parish-input"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="parish-label">Gender</label>
                                    <select
                                        value={profileGender}
                                        onChange={(e) => setProfileGender(e.target.value)}
                                        className="parish-select"
                                    >
                                        <option value="">Unspecified</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Prefer not to say">Prefer not to say</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="parish-label">Civil Status</label>
                                    <select
                                        value={profileCivilStatus}
                                        onChange={(e) => setProfileCivilStatus(e.target.value)}
                                        className="parish-select"
                                    >
                                        <option value="">Unspecified</option>
                                        <option value="Single">Single</option>
                                        <option value="Married">Married</option>
                                        <option value="Widowed">Widowed</option>
                                        <option value="Separated">Separated</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="parish-label">Barangay</label>
                                    <input
                                        type="text"
                                        value={profileBarangay}
                                        onChange={(e) => setProfileBarangay(e.target.value)}
                                        placeholder="Brgy. Tres de Mayo"
                                        className="parish-input"
                                    />
                                </div>
                                <div>
                                    <label className="parish-label">Complete Address</label>
                                    <input
                                        type="text"
                                        value={profileAddress}
                                        onChange={(e) => setProfileAddress(e.target.value)}
                                        placeholder="House No., Street, Purok"
                                        className="parish-input"
                                    />
                                </div>
                            </div>

                            <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-[11px] text-slate-600 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={profileConsent}
                                    onChange={(e) => setProfileConsent(e.target.checked)}
                                    className="mt-0.5 size-4 rounded border-slate-300"
                                />
                                <span className="leading-relaxed">
                                    <strong className="text-slate-800">RA 10173 Data Privacy Consent:</strong> Record is used solely for pastoral care, sacrament scheduling, and parish announcements.
                                </span>
                            </label>

                            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowEditProfileModal(false)}
                                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingProfile}
                                    className="px-5 py-2.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] text-xs font-semibold text-white disabled:opacity-50 cursor-pointer shadow-xs"
                                >
                                    {isSavingProfile ? 'Saving...' : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
