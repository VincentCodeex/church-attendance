<?php

use App\Http\Controllers\AnnouncementController;
use App\Http\Controllers\AppointmentController;
use App\Http\Controllers\AutomationController;
use App\Http\Controllers\HouseholdController;
use App\Http\Controllers\MinistryController;
use App\Http\Controllers\ParishAnalyticsController;
use App\Http\Controllers\ParishController;
use App\Http\Controllers\ParishEventController;
use App\Http\Controllers\ParishionerVerificationController;
use App\Http\Controllers\SacramentalRecordController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public Sanctuary Routes & Portal Entry
|--------------------------------------------------------------------------
*/
Route::get('/', [ParishController::class, 'showLogin'])->name('home');
Route::get('/login', [ParishController::class, 'showLogin'])->name('login');
Route::get('/logout', [ParishController::class, 'webLogout'])->name('web.logout');
Route::get('/kiosk', [ParishController::class, 'showKiosk'])->name('parish.kiosk');
Route::get('/announcements', [AnnouncementController::class, 'showPublicPage'])->name('parish.public-announcements');
Route::get('/api/public/announcements', [AnnouncementController::class, 'publicIndex'])->name('api.public.announcements');

// Public Email Verification Landing Route & 6-Digit Code Verification
Route::get('/parish/verify-email/{id}/{hash}', [ParishionerVerificationController::class, 'verify'])
    ->name('parish.verification.verify');
Route::get('/parish/verify-code', [ParishionerVerificationController::class, 'showCodeForm'])
    ->name('parish.verification.code-form');
Route::post('/parish/verify-code', [ParishionerVerificationController::class, 'verifyCodeWeb'])
    ->name('parish.verification.code-submit');

// Public Sanctuary APIs
Route::prefix('api/parish')->group(function () {
    Route::post('/login', [ParishController::class, 'apiLogin'])->name('api.parish.login');
    Route::post('/logout', [ParishController::class, 'apiLogout'])->name('api.parish.logout');
    Route::get('/state', [ParishController::class, 'apiState'])->name('api.parish.state');
    Route::get('/session-check', [ParishController::class, 'apiSessionCheck'])->name('api.parish.session-check');
    Route::post('/check-in', [ParishController::class, 'apiCheckIn'])->name('api.parish.checkin');
    Route::post('/check-in/qr', [ParishController::class, 'apiCheckInByQr'])->name('api.parish.checkin.qr');
    Route::post('/verify-code', [ParishionerVerificationController::class, 'verifyCodeApi'])->name('api.parish.verify-code');
});

/*
|--------------------------------------------------------------------------
| Authenticated & Active Protected Routes (Defense-in-Depth Layer)
|--------------------------------------------------------------------------
*/
Route::middleware(['auth', 'active', 'no_cache'])->group(function () {

    // Central dashboard router: validates authentication and routes to role-specific dashboard
    Route::get('/dashboard', [ParishController::class, 'showDashboard'])->name('dashboard');

    // 1. Super Admin Zone (Strictly isolated to Super Admin)
    Route::middleware(['role:Super Admin', 'permission:view super admin dashboard|view-dashboard'])
        ->prefix('super-admin')
        ->group(function () {
            Route::get('/dashboard', [ParishController::class, 'showSuperAdminDashboard'])->name('super-admin.dashboard');
            Route::get('/users', [ParishController::class, 'showSuperAdminUsers'])->name('super-admin.users');
            Route::get('/settings', [ParishController::class, 'showSuperAdminSettings'])->name('super-admin.settings');
        });

    // 2. Parish Administrator Zone (Super Admin)
    Route::middleware(['role:Super Admin', 'permission:view admin dashboard|view-dashboard'])
        ->prefix('admin')
        ->group(function () {
            Route::get('/dashboard', [ParishController::class, 'showAdminDashboard'])->name('admin.dashboard');
            Route::get('/users', [ParishController::class, 'showAdminUsers'])->name('admin.users');
        });
    Route::get('/admin', fn () => redirect()->route('admin.dashboard'))
        ->middleware(['role:Super Admin']);

    // 3. Parish Office Staff Zone
    Route::middleware(['role:Staff|Super Admin', 'permission:view staff dashboard|view-dashboard'])
        ->prefix('staff')
        ->group(function () {
            Route::get('/dashboard', [ParishController::class, 'showStaffDashboard'])->name('staff.dashboard');
        });

    // 4. Ministry Servant Zone
    Route::middleware(['role:Servant|Staff|Super Admin'])
        ->prefix('servant')
        ->group(function () {
            Route::get('/dashboard', [ParishController::class, 'showServantDashboard'])->name('servant.dashboard');
        });

    // 5. Parishioner / Registered Member Zone
    Route::middleware(['role:Parishioner|Servant|Staff|Super Admin'])
        ->prefix('parishioner')
        ->group(function () {
            Route::get('/dashboard', [ParishController::class, 'showParishionerDashboard'])->name('parishioner.dashboard');
        });
    Route::get('/user/dashboard', fn () => redirect()->route('parishioner.dashboard'));

    // 5. IDOR-Protected User Record Routes (Guarded by UserPolicy via authorize())
    Route::get('/users/{user}', [ParishController::class, 'showUser'])->name('users.show');
    Route::get('/users/{user}/edit', [ParishController::class, 'editUser'])->name('users.edit');
    Route::put('/users/{user}', [ParishController::class, 'updateUserRecord'])->name('users.update');

    // 6. Sensitive Parish Operations & CRUD APIs (Server-Side Verified)
    Route::prefix('api/parish')->group(function () {
        // Attendance Management CRUD
        Route::delete('/attendance/{id}', [ParishController::class, 'apiDeleteAttendance']);
        Route::put('/attendance/{id}', [ParishController::class, 'apiUpdateAttendance']);
        Route::post('/attendance/excuse', [ParishController::class, 'apiExcuseAttendance']);
        Route::post('/attendance/report-absence', [ParishController::class, 'apiReportAbsence']);
        Route::post('/attendance/revoke-absence', [ParishController::class, 'apiRevokeAbsence']);

        // Parishioners Roster CRUD, Duplicate Detection, Merge & CSV Import/Export
        Route::get('/parishioners/export', [ParishController::class, 'apiExportParishionersCsv']);
        Route::post('/parishioners/import', [ParishController::class, 'apiImportParishionersCsv']);
        Route::post('/parishioners/check-duplicates', [ParishController::class, 'apiCheckDuplicates']);
        Route::post('/parishioners/merge', [ParishController::class, 'apiMergeParishioners']);
        Route::post('/parishioners', [ParishController::class, 'apiStoreParishioner']);
        Route::put('/parishioners/{id}', [ParishController::class, 'apiUpdateParishioner']);
        Route::delete('/parishioners/{id}', [ParishController::class, 'apiDeleteParishioner']);
        Route::post('/parishioners/{id}/archive', [ParishController::class, 'apiArchiveParishioner']);
        Route::post('/parishioners/{id}/restore', [ParishController::class, 'apiRestoreParishioner']);
        Route::post('/parishioners/{id}/resend-verification', [ParishionerVerificationController::class, 'resendVerification']);
        Route::post('/parishioners/{id}/correct-email', [ParishionerVerificationController::class, 'correctEmail']);
        Route::get('/parishioners/{id}/verification-status', [ParishionerVerificationController::class, 'getVerificationStatus']);
        Route::post('/parishioners/{id}/verify-code', [ParishionerVerificationController::class, 'verifyCodeApi']);

        // Sacramental Records (Baptism, First Communion, Confirmation, Marriage)
        Route::get('/parishioners/{parishionerId}/sacraments', [SacramentalRecordController::class, 'index']);
        Route::post('/parishioners/{parishionerId}/sacraments', [SacramentalRecordController::class, 'store']);
        Route::match(['post', 'put'], '/sacraments/{id}', [SacramentalRecordController::class, 'update']);
        Route::post('/sacraments/{id}/verify', [SacramentalRecordController::class, 'verify']);
        Route::delete('/sacraments/{id}', [SacramentalRecordController::class, 'destroy']);
        Route::get('/sacraments/{id}/document', [SacramentalRecordController::class, 'downloadDocument']);

        // Parishioner Self-Service In-Dashboard Email Verification & Profile Update
        Route::post('/my-email/verify-code', [ParishionerVerificationController::class, 'verifyOwnCode']);
        Route::post('/my-email/resend-verification', [ParishionerVerificationController::class, 'resendOwnVerification']);
        Route::put('/my-profile', [ParishController::class, 'apiUpdateOwnProfile']);

        // Module 2: Household & Family Management
        Route::get('/households/export', [HouseholdController::class, 'exportCsv']);
        Route::get('/households', [HouseholdController::class, 'index']);
        Route::post('/households', [HouseholdController::class, 'store']);
        Route::put('/households/{id}', [HouseholdController::class, 'update']);
        Route::delete('/households/{id}', [HouseholdController::class, 'destroy']);
        Route::post('/households/{id}/members', [HouseholdController::class, 'addMember']);
        Route::delete('/households/{id}/members/{parishionerId}', [HouseholdController::class, 'removeMember']);

        // Module 3: Parish Announcement & Information Center
        Route::get('/announcements', [AnnouncementController::class, 'index']);
        Route::post('/announcements', [AnnouncementController::class, 'store']);
        Route::match(['post', 'put'], '/announcements/{id}', [AnnouncementController::class, 'update']);
        Route::post('/announcements/{id}/read', [AnnouncementController::class, 'markRead']);
        Route::delete('/announcements/{id}', [AnnouncementController::class, 'destroy']);

        // Module 4: Parish Appointment Management
        Route::get('/appointments/types', [AppointmentController::class, 'types']);
        Route::put('/appointments/types/{id}', [AppointmentController::class, 'updateType']);
        Route::get('/appointments/availability', [AppointmentController::class, 'availability']);
        Route::post('/appointments/slots/block', [AppointmentController::class, 'blockSlot']);
        Route::get('/appointments', [AppointmentController::class, 'index']);
        Route::post('/appointments', [AppointmentController::class, 'store']);
        Route::post('/appointments/{id}/assign', [AppointmentController::class, 'assign']);
        Route::post('/appointments/{id}/review', [AppointmentController::class, 'review']);
        Route::post('/appointments/{id}/self-action', [AppointmentController::class, 'cancelOrRescheduleOwn']);
        Route::get('/appointments/{id}/document', [AppointmentController::class, 'downloadDocument']);

        // Module 5: Parish Events & Calendar
        Route::get('/events', [ParishEventController::class, 'index']);
        Route::post('/events', [ParishEventController::class, 'store']);
        Route::match(['post', 'put'], '/events/{id}', [ParishEventController::class, 'update']);
        Route::delete('/events/{id}', [ParishEventController::class, 'destroy']);
        Route::post('/events/{id}/register', [ParishEventController::class, 'register']);
        Route::post('/events/{id}/cancel-registration', [ParishEventController::class, 'cancelRegistration']);

        // Module 8: Enhanced Ministry Management (Multi-Ministry)
        Route::get('/ministries', [MinistryController::class, 'index']);
        Route::post('/ministries', [MinistryController::class, 'store']);
        Route::put('/ministries/{id}', [MinistryController::class, 'update']);
        Route::post('/ministries/{id}/members', [MinistryController::class, 'addMember']);
        Route::delete('/ministries/{id}/members/{parishionerId}', [MinistryController::class, 'removeMember']);
        Route::post('/ministries/{id}/transfer', [MinistryController::class, 'transferMember']);

        // Module 10: Parish Reports & Analytics
        Route::get('/analytics/summary', [ParishAnalyticsController::class, 'summary']);
        Route::get('/analytics/export', [ParishAnalyticsController::class, 'exportCsv']);

        // Mass Celebrations & Liturgical Schedules CRUD
        Route::post('/masses', [ParishController::class, 'apiStoreMass']);
        Route::put('/masses/{id}', [ParishController::class, 'apiUpdateMass']);
        Route::delete('/masses/{id}', [ParishController::class, 'apiDeleteMass']);
        Route::put('/masses/{id}/assignments', [ParishController::class, 'apiUpdateMassAssignments']);
        Route::post('/masses/{id}/active', [ParishController::class, 'apiSetActiveMass']);
        Route::post('/masses/{id}/complete', [ParishController::class, 'apiCompleteMass']);
        Route::post('/masses/{id}/reopen', [ParishController::class, 'apiReopenMass']);

        // Administrators & Access Control Operations
        Route::post('/admins', [ParishController::class, 'apiStoreAdmin']);
        Route::post('/admins/{id}/switch', [ParishController::class, 'apiSwitchAdmin']);
        Route::post('/season', [ParishController::class, 'apiSetLiturgicalSeason']);
        Route::post('/reset-db', [ParishController::class, 'apiResetDatabase']);

        // RBAC Management Matrix
        Route::get('/roles', [ParishController::class, 'apiGetRoles']);
        Route::post('/roles', [ParishController::class, 'apiCreateRole']);
        Route::post('/roles/sync-all', [ParishController::class, 'apiSyncAllRoles']);
        Route::put('/roles/{id}/permissions', [ParishController::class, 'apiUpdateRolePermissions']);
        Route::delete('/roles/{id}', [ParishController::class, 'apiDeleteRole']);
        Route::get('/permissions', [ParishController::class, 'apiGetPermissions']);
        Route::post('/permissions', [ParishController::class, 'apiCreatePermission']);
        Route::put('/users/{id}/role', [ParishController::class, 'apiUpdateUserRole']);
        Route::put('/users/{id}', [ParishController::class, 'apiUpdateUserAccount']);
        Route::post('/users/{id}/status', [ParishController::class, 'apiToggleUserStatus']);
        Route::post('/users/{id}/reset-password', [ParishController::class, 'apiResetUserPassword']);
        Route::post('/users/admin', [ParishController::class, 'apiCreateSuperAdminOrAdmin']);

        // Extended RBAC features (Activity Logs, Notifications, Settings)
        Route::get('/activity-logs', [ParishController::class, 'apiGetActivityLogs']);
        Route::get('/notifications', [ParishController::class, 'apiGetNotifications']);
        Route::post('/notifications/read-all', [ParishController::class, 'apiMarkAllNotificationsRead']);
        Route::post('/notifications/{id}/read', [ParishController::class, 'apiMarkNotificationRead']);
        Route::post('/settings', [ParishController::class, 'apiSaveSettings']);

        // Automation & Email Management
        Route::get('/automation/overview', [AutomationController::class, 'overview']);
        Route::get('/automation/settings', [AutomationController::class, 'getSettings']);
        Route::put('/automation/settings', [AutomationController::class, 'updateSettings']);
        Route::get('/automation/recipients', [AutomationController::class, 'getRecipients']);
        Route::post('/automation/recipients', [AutomationController::class, 'storeRecipient']);
        Route::put('/automation/recipients/{id}', [AutomationController::class, 'updateRecipient']);
        Route::delete('/automation/recipients/{id}', [AutomationController::class, 'deleteRecipient']);
        Route::get('/automation/email-logs', [AutomationController::class, 'getEmailLogs']);
        Route::post('/automation/trigger-report', [AutomationController::class, 'triggerReport']);
        Route::post('/automation/test-email', [AutomationController::class, 'sendTestEmail']);
        Route::get('/automation/smtp-status', [AutomationController::class, 'checkSmtpStatus']);
        Route::post('/automation/smtp-config', [AutomationController::class, 'updateSmtpConfig']);
    });
});

require __DIR__.'/settings.php';
