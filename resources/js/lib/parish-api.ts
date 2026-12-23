import { AdminUser, AttendanceRecord, AuthUserProfile, LiturgicalSeason, MassCelebration, Parishioner, ParishPermission, ParishRole, RbacUser, ParishActivityLog, ParishNotification, ParishSystemSettings } from '@/types/parish';
import { ParishState } from './parish-store';

export async function fetchParishState(): Promise<ParishState> {
    const res = await fetch('/api/parish/state', {
        headers: { credentials: 'same-origin', Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to fetch parish state');
    return res.json();
}

export async function apiCheckIn(record: Omit<AttendanceRecord, 'id'>): Promise<{ success: boolean; record: AttendanceRecord; state: ParishState }> {
    const res = await fetch('/api/parish/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(record),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Check-in failed');
    return json;
}

export async function apiDeleteAttendance(id: string): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch(`/api/parish/attendance/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Delete attendance failed');
    return res.json();
}

export async function apiAddParishioner(data: {
    name: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    nameExtension?: string;
    preferredName?: string;
    zone: string;
    gkk: string;
    ministry?: string;
    pin?: string;
    email?: string;
    phone?: string;
    alternativePhone?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    emergencyContactRelationship?: string;
    dateOfBirth?: string | null;
    gender?: string;
    nationality?: string;
    placeOfBirth?: string;
    occupation?: string;
    previousParish?: string;
    houseNumber?: string;
    street?: string;
    purokSubdivision?: string;
    address?: string;
    barangay?: string;
    municipalityCity?: string;
    province?: string;
    region?: string;
    zipCode?: string;
    civilStatus?: string;
    membershipStatus?: string;
    householdId?: number | null;
    householdRole?: string;
    privacyConsent?: boolean;
}): Promise<{
    success: boolean;
    parishioner: Parishioner;
    state: ParishState;
    verification_status?: string;
    verification_message?: string;
    verification_error?: string | null;
}> {
    const res = await fetch('/api/parish/parishioners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) {
        const errorMsg = json.message || (json.errors ? Object.values(json.errors).flat().join(', ') : 'Add parishioner failed');
        throw new Error(errorMsg);
    }
    return json;
}

export async function apiUpdateParishioner(id: string, data: Partial<Parishioner>): Promise<{
    success: boolean;
    state: ParishState;
    verification_status?: string;
    verification_message?: string;
    verification_error?: string | null;
}> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) {
        const errorMsg = json.message || (json.errors ? Object.values(json.errors).flat().join(', ') : 'Update parishioner failed');
        throw new Error(errorMsg);
    }
    return json;
}

export async function apiDeleteParishioner(id: string): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Delete parishioner failed');
    return res.json();
}

export async function apiCreateMass(data: Partial<MassCelebration>): Promise<{ success: boolean; massId: string; state: ParishState }> {
    const res = await fetch('/api/parish/masses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Create mass failed');
    return res.json();
}

export async function apiUpdateMass(massId: string, data: Partial<MassCelebration>): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch(`/api/parish/masses/${encodeURIComponent(massId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Update mass failed');
    return res.json();
}

export async function apiCompleteMass(massId: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/masses/${encodeURIComponent(massId)}/complete`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Complete mass failed');
    return res.json();
}

export async function apiReopenMass(massId: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/masses/${encodeURIComponent(massId)}/reopen`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Reopen mass failed');
    return res.json();
}

export async function apiDeleteMass(massId: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/masses/${encodeURIComponent(massId)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Delete mass failed');
    return res.json();
}

export async function apiUpdateMassAssignments(
    massId: string,
    slots: MassCelebration['slots'],
    forceOverride = false,
): Promise<{ success: boolean; state?: ParishState; conflict?: boolean; message?: string; conflicts?: Array<{ parishioner_name: string; conflicting_mass: string; date: string; time: string }> }> {
    const res = await fetch(`/api/parish/masses/${encodeURIComponent(massId)}/assignments`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ slots, force_override: forceOverride }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) {
        return { success: false, conflict: true, message: data.message, conflicts: data.conflicts };
    }
    if (!res.ok) throw new Error(data.message || 'Update assignments failed');
    return data;
}

export async function apiSetActiveMass(massId: string): Promise<{ success: boolean; activeMassId: string; state: ParishState }> {
    const res = await fetch(`/api/parish/masses/${encodeURIComponent(massId)}/active`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Set active mass failed');
    return res.json();
}

export async function apiCreateAdmin(data: {
    name: string;
    title: string;
    role: string;
    username: string;
    email: string;
    pin: string;
}): Promise<{ success: boolean; adminId: string; state: ParishState }> {
    const res = await fetch('/api/parish/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Create admin failed');
    return res.json();
}

export async function apiSwitchAdmin(adminId: string): Promise<{ success: boolean; currentAdminId: string; state: ParishState }> {
    const res = await fetch(`/api/parish/admins/${encodeURIComponent(adminId)}/switch`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Switch admin failed');
    return res.json();
}

export async function apiResetDatabase(): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch('/api/parish/reset-db', {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Reset database failed');
    return res.json();
}

export async function apiSetLiturgicalSeason(
    season: LiturgicalSeason
): Promise<{ success: boolean; liturgicalSeason: LiturgicalSeason; state: ParishState }> {
    const res = await fetch('/api/parish/season', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ season }),
    });
    if (!res.ok) throw new Error('Failed to update liturgical season in database');
    return res.json();
}

/**
 * RBAC & Authentication API Calls
 */

export async function apiLogin(identifier: string, pin: string): Promise<{ success: boolean; user: AuthUserProfile; state: ParishState; message?: string }> {
    const res = await fetch('/api/parish/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ identifier, pin }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
        throw new Error(data.message || 'Login failed. Please verify your email and PIN.');
    }
    return data;
}

export async function apiLogout(): Promise<{ success: boolean }> {
    const res = await fetch('/api/parish/logout', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
    });
    return res.json();
}

export async function apiGetRoles(): Promise<{ success: boolean; roles: ParishRole[] }> {
    const res = await fetch('/api/parish/roles', {
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to fetch roles');
    return res.json();
}

export async function apiCreateRole(name: string, permissions: string[]): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch('/api/parish/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name, permissions }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to create role');
    return data;
}

export async function apiUpdateRolePermissions(roleId: number, permissions: string[]): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/roles/${roleId}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ permissions }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update role permissions');
    return data;
}

export async function apiDeleteRole(roleId: number): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/roles/${roleId}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to delete role');
    return data;
}

export async function apiGetPermissions(): Promise<{ success: boolean; permissions: ParishPermission[] }> {
    const res = await fetch('/api/parish/permissions', {
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to fetch permissions');
    return res.json();
}

export async function apiCreatePermission(data: { name: string; category: string; module?: string }): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch('/api/parish/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok || !result.success) throw new Error(result.message || 'Failed to create permission');
    return result;
}

export async function apiUpdateUserRole(userId: string, role: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update user role');
    return data;
}

export async function apiSyncAllRoles(): Promise<{ success: boolean; message: string; state: ParishState; summary?: any }> {
    const res = await fetch('/api/parish/roles/sync-all', {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to synchronize roles');
    return data;
}

export async function apiCreateRbacAdmin(data: {
    name: string;
    email: string;
    role: 'super_admin' | 'staff' | 'servant' | 'parishioner' | 'admin';
    pin: string;
    password?: string;
    title?: string;
}): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch('/api/parish/users/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok || !result.success) throw new Error(result.message || 'Failed to create user account');
    return result;
}

export async function apiUpdateUserAccount(
    userId: string,
    data: {
        name: string;
        email: string;
        status?: 'active' | 'inactive';
        title?: string;
        is_parish_priest?: boolean;
        can_handle_appointments?: boolean;
    }
): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok || !result.success) throw new Error(result.message || 'Failed to update user account');
    return result;
}

export async function apiToggleUserStatus(
    userId: string,
    status?: 'active' | 'inactive'
): Promise<{ success: boolean; status: string; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/users/${userId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(status ? { status } : {}),
    });
    const result = await res.json();
    if (!res.ok || !result.success) throw new Error(result.message || 'Failed to change account status');
    return result;
}

export async function apiResetUserPassword(
    userId: string,
    newPassword: string
): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/users/${userId}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ new_password: newPassword }),
    });
    const result = await res.json();
    if (!res.ok || !result.success) throw new Error(result.message || 'Failed to reset password/PIN');
    return result;
}

export async function apiArchiveParishioner(id: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/parishioners/${id}/archive`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to archive parishioner');
    return data;
}

export async function apiRestoreParishioner(id: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch(`/api/parish/parishioners/${id}/restore`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to restore parishioner');
    return data;
}

export async function apiUpdateAttendance(
    id: string,
    statusOrUpdates: string | Partial<AttendanceRecord>,
    checkInTime?: string
): Promise<{ success: boolean; state: ParishState }> {
    const payload = typeof statusOrUpdates === 'string'
        ? { status: statusOrUpdates, checkInTime }
        : statusOrUpdates;
    const res = await fetch(`/api/parish/attendance/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update attendance record');
    return data;
}

export async function apiExcuseAttendance(parishionerId: string, massId?: string, reason?: string): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch('/api/parish/attendance/excuse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ parishionerId, massId, reason }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to excuse attendance');
    return data;
}

export async function apiReportAbsence(massId: string, reason?: string, parishionerId?: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch('/api/parish/attendance/report-absence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ massId, reason, parishionerId }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to report absence');
    return data;
}

export async function apiRevokeAbsence(massId: string, parishionerId?: string): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch('/api/parish/attendance/revoke-absence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ massId, parishionerId }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to cancel absence');
    return data;
}

export async function apiGetActivityLogs(): Promise<{ success: boolean; logs: ParishActivityLog[] }> {
    const res = await fetch('/api/parish/activity-logs', {
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to fetch activity logs');
    return res.json();
}

export async function apiGetNotifications(): Promise<{ success: boolean; notifications: ParishNotification[] }> {
    const res = await fetch('/api/parish/notifications', {
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to fetch notifications');
    return res.json();
}

export async function apiMarkNotificationRead(id: string): Promise<{ success: boolean; state: ParishState }> {
    const res = await fetch(`/api/parish/notifications/${id}/read`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error('Failed to mark notification read');
    return data;
}

export async function apiSaveSettings(settings: Partial<ParishSystemSettings>): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch('/api/parish/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(settings),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to save settings');
    return data;
}

// --- Automation & Email Management APIs ---

export async function apiGetAutomationOverview(): Promise<import('@/types/parish').AutomationOverviewData> {
    const res = await fetch('/api/parish/automation/overview', {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch automation overview');
    return data;
}

export async function apiGetAutomationSettings(): Promise<{ status: string; settings: import('@/types/parish').AutomationSettingsRecord }> {
    const res = await fetch('/api/parish/automation/settings', {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch automation settings');
    return data;
}

export async function apiUpdateAutomationSettings(settings: Partial<import('@/types/parish').AutomationSettingsRecord>): Promise<{ status: string; message: string; settings: import('@/types/parish').AutomationSettingsRecord }> {
    const res = await fetch('/api/parish/automation/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(settings),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update automation settings');
    return data;
}

export async function apiGetAutomationRecipients(): Promise<{ status: string; recipients: import('@/types/parish').AutomationRecipientRecord[] }> {
    const res = await fetch('/api/parish/automation/recipients', {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch recipients');
    return data;
}

export async function apiStoreAutomationRecipient(data: Partial<import('@/types/parish').AutomationRecipientRecord>): Promise<{ status: string; message: string; recipient: import('@/types/parish').AutomationRecipientRecord }> {
    const res = await fetch('/api/parish/automation/recipients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || 'Failed to add recipient');
    return result;
}

export async function apiUpdateAutomationRecipient(id: number, data: Partial<import('@/types/parish').AutomationRecipientRecord>): Promise<{ status: string; message: string; recipient: import('@/types/parish').AutomationRecipientRecord }> {
    const res = await fetch(`/api/parish/automation/recipients/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || 'Failed to update recipient');
    return result;
}

export async function apiDeleteAutomationRecipient(id: number): Promise<{ status: string; message: string }> {
    const res = await fetch(`/api/parish/automation/recipients/${id}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || 'Failed to delete recipient');
    return result;
}

export async function apiGetEmailLogs(params?: {
    search?: string;
    status?: string;
    type?: string;
    page?: number;
    per_page?: number;
}): Promise<{ status: string; logs: { data: import('@/types/parish').EmailLogRecord[]; total: number; current_page: number; last_page: number; per_page: number } }> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.set('search', params.search);
    if (params?.status) searchParams.set('status', params.status);
    if (params?.type) searchParams.set('type', params.type);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.per_page) searchParams.set('per_page', String(params.per_page));

    const res = await fetch(`/api/parish/automation/email-logs?${searchParams.toString()}`, {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch email history');
    return data;
}

export async function apiTriggerReport(reportType: 'daily' | 'weekly' | 'monthly', date?: string): Promise<{ status: string; message: string; recipients_count: number }> {
    const res = await fetch('/api/parish/automation/trigger-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ report_type: reportType, date }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to trigger report');
    return data;
}

export async function apiSendTestEmail(email?: string): Promise<{ status: string; message: string; log_id?: number }> {
    const res = await fetch('/api/parish/automation/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to send test email');
    return data;
}

export async function apiCheckSmtpStatus(): Promise<{ status: string; smtp: import('@/types/parish').SmtpDiagnosticInfo }> {
    const res = await fetch('/api/parish/automation/smtp-status', {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to check SMTP status');
    return data;
}

export async function apiUpdateSmtpConfig(config: {
    mailer: string;
    host?: string;
    port?: number;
    encryption?: string;
    username?: string;
    password?: string;
    from_address?: string;
    from_name?: string;
}): Promise<{ status: string; message: string; smtp: import('@/types/parish').SmtpDiagnosticInfo }> {
    const res = await fetch('/api/parish/automation/smtp-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(config),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update SMTP settings');
    return data;
}

// --- Parishioner Email Verification APIs ---

export async function apiResendVerification(id: string): Promise<{ success: boolean; status: string; message: string; error?: string | null; parishioner: Partial<import('@/types/parish').Parishioner> }> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(id)}/resend-verification`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to resend verification email');
    return data;
}

export async function apiCorrectEmail(id: string, email: string): Promise<{ success: boolean; status: string; message: string; error?: string | null; parishioner: Partial<import('@/types/parish').Parishioner> }> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(id)}/correct-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || (data.errors?.email ? data.errors.email[0] : 'Failed to update email'));
    return data;
}

export async function apiGetVerificationStatus(id: string): Promise<{ success: boolean; status: any }> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(id)}/verification-status`, {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch verification status');
    return data;
}

export async function apiVerifyCode(code: string, id?: string, email?: string): Promise<{ success: boolean; result: string; message: string; parishioner?: Partial<import('@/types/parish').Parishioner> }> {
    const res = await fetch('/api/parish/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ code, id, email }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Verification failed');
    return data;
}

export async function apiVerifyMyEmailCode(code: string): Promise<{ success: boolean; result: string; message: string; parishioner?: Partial<import('@/types/parish').Parishioner> }> {
    const res = await fetch('/api/parish/my-email/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) {
        const msg = data.message || (data.errors?.code ? data.errors.code[0] : 'Invalid or expired verification code');
        throw new Error(msg);
    }
    return data;
}

export async function apiResendMyVerificationEmail(): Promise<{ success: boolean; status: string; message: string; parishioner?: Partial<import('@/types/parish').Parishioner> }> {
    const res = await fetch('/api/parish/my-email/resend-verification', {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Unable to resend verification code');
    return data;
}

// --- Parishioner Self-Service Profile & CSV Import ---

export async function apiUpdateOwnProfile(payload: {
    phone?: string;
    dateOfBirth?: string | null;
    gender?: string;
    address?: string;
    barangay?: string;
    civilStatus?: string;
    privacyConsent?: boolean;
}): Promise<{ success: boolean; message: string; state: ParishState }> {
    const res = await fetch('/api/parish/my-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update profile');
    return data;
}

export async function apiImportParishionersCsv(file: File): Promise<{ success: boolean; imported: number; skipped: number; message: string; state: ParishState }> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/parish/parishioners/import', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'CSV import failed');
    return data;
}

// --- Module 2: Household Management APIs ---

export async function apiGetHouseholds(params?: { search?: string; barangay?: string; zone?: string }): Promise<{ status: string; households: import('@/types/parish').HouseholdRecord[] }> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.barangay && params.barangay !== 'All') qs.set('barangay', params.barangay);
    if (params?.zone && params.zone !== 'All') qs.set('zone', params.zone);
    const res = await fetch(`/api/parish/households${qs.toString() ? `?${qs.toString()}` : ''}`, { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load households');
    return data;
}

export async function apiCreateHousehold(payload: Record<string, any>): Promise<{ status: string; message: string; household: import('@/types/parish').HouseholdRecord }> {
    const res = await fetch('/api/parish/households', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create household');
    return data;
}

export async function apiUpdateHousehold(id: number, payload: Record<string, any>): Promise<{ status: string; message: string; household: import('@/types/parish').HouseholdRecord }> {
    const res = await fetch(`/api/parish/households/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update household');
    return data;
}

export async function apiDeleteHousehold(id: number): Promise<{ status: string; message: string }> {
    const res = await fetch(`/api/parish/households/${id}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete household');
    return data;
}

export async function apiAddHouseholdMember(householdId: number, payload: { parishioner_id: string; household_role?: string; set_as_representative?: boolean }) {
    const res = await fetch(`/api/parish/households/${householdId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to add member');
    return data;
}

export async function apiRemoveHouseholdMember(householdId: number, parishionerId: string) {
    const res = await fetch(`/api/parish/households/${householdId}/members/${encodeURIComponent(parishionerId)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to remove member');
    return data;
}

// --- Module 3: Announcement Center APIs ---

export async function apiGetAnnouncements(params?: { status?: string; category?: string; publication_type?: string }): Promise<{
    status: string;
    announcements: import('@/types/parish').AnnouncementRecord[];
    unread_count: number;
    categories: string[];
    ministries?: string[];
    can_publish_public_bulletin?: boolean;
}> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.publication_type && params.publication_type !== 'All') qs.set('publication_type', params.publication_type);
    const res = await fetch(`/api/parish/announcements${qs.toString() ? `?${qs.toString()}` : ''}`, { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load announcements');
    return data;
}

export async function apiCreateAnnouncement(formData: FormData): Promise<{ status: string; message: string; announcement: import('@/types/parish').AnnouncementRecord }> {
    const res = await fetch('/api/parish/announcements', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to save announcement');
    return data;
}

export async function apiUpdateAnnouncement(id: number, formData: FormData): Promise<{ status: string; message: string; announcement: import('@/types/parish').AnnouncementRecord }> {
    const res = await fetch(`/api/parish/announcements/${id}`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update announcement');
    return data;
}

export async function apiMarkAnnouncementRead(id: number): Promise<{ status: string }> {
    const res = await fetch(`/api/parish/announcements/${id}/read`, { method: 'POST', headers: { Accept: 'application/json' } });
    return res.json();
}

export async function apiDeleteAnnouncement(id: number): Promise<{ status: string }> {
    const res = await fetch(`/api/parish/announcements/${id}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete announcement');
    return data;
}

// --- Module 4: Parish Appointments APIs ---

export async function apiGetAppointments(params?: { scope?: string }): Promise<{
    status: string;
    appointments: import('@/types/parish').AppointmentRecord[];
    types: import('@/types/parish').AppointmentTypeRecord[];
    blocked_slots: any[];
    assignable_personnel?: import('@/types/parish').AssignablePersonnel[];
    current_user_id?: number;
    is_parish_priest?: boolean;
}> {
    const qs = params?.scope ? `?scope=${encodeURIComponent(params.scope)}` : '';
    const res = await fetch(`/api/parish/appointments${qs}`, { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load appointments');
    return data;
}

export async function apiCheckAppointmentAvailability(date: string, appointmentTypeId: number): Promise<{ status: string; daily_count: number; daily_limit: number; daily_limit_reached: boolean; slots: Array<{ time: string; available: boolean; reason: string }> }> {
    const qs = new URLSearchParams({ date, appointment_type_id: String(appointmentTypeId) });
    const res = await fetch(`/api/parish/appointments/availability?${qs.toString()}`, { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to check slot availability');
    return data;
}

export async function apiCreateAppointment(formData: FormData): Promise<{ status: string; message: string; appointment: import('@/types/parish').AppointmentRecord }> {
    const res = await fetch('/api/parish/appointments', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to submit appointment request');
    return data;
}

export async function apiAssignAppointment(
    id: number,
    payload: { assigned_personnel_id: number; location?: string; admin_notes?: string; status?: string },
) {
    const res = await fetch(`/api/parish/appointments/${id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to assign appointment');
    return data;
}

export async function apiReviewAppointment(
    id: number,
    payload: {
        status: string;
        admin_notes?: string;
        suggested_date?: string;
        suggested_time?: string;
        assigned_personnel_id?: number | null;
        location?: string;
    },
) {
    const res = await fetch(`/api/parish/appointments/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to review appointment');
    return data;
}

export async function apiAppointmentSelfAction(id: number, payload: { action: 'cancel' | 'request_reschedule'; suggested_date?: string; suggested_time?: string; notes?: string }) {
    const res = await fetch(`/api/parish/appointments/${id}/self-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update appointment');
    return data;
}

export async function apiUpdateAppointmentType(id: number, payload: { daily_limit: number; duration_minutes?: number }) {
    const res = await fetch(`/api/parish/appointments/types/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update appointment type');
    return data;
}

export async function apiBlockAppointmentSlot(payload: { specific_date: string; start_time: string; notes?: string }) {
    const res = await fetch('/api/parish/appointments/slots/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to block slot');
    return data;
}

// --- Module 5: Parish Events & Calendar APIs ---

export async function apiGetParishEvents(): Promise<{
    status: string;
    events: import('@/types/parish').ParishEventRecord[];
    masses: any[];
    appointments?: Array<{
        id: number;
        reference_code: string;
        title: string;
        date: string;
        time: string;
        status: string;
        requester_name: string;
        assigned_personnel_name?: string | null;
        is_assigned_to_me?: boolean;
    }>;
    categories: string[];
    ministries?: string[];
}> {
    const res = await fetch('/api/parish/events', { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load parish events');
    return data;
}

export async function apiCreateParishEvent(payload: Record<string, any> | FormData) {
    const isForm = payload instanceof FormData;
    const res = await fetch('/api/parish/events', {
        method: 'POST',
        headers: isForm ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: isForm ? payload : JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.status === 409) {
        return { conflict: true, message: data.message };
    }
    if (!res.ok) throw new Error(data.message || 'Failed to create event');
    return data;
}

export async function apiUpdateParishEvent(id: number, payload: Record<string, any> | FormData) {
    const isForm = payload instanceof FormData;
    const res = await fetch(`/api/parish/events/${id}`, {
        method: isForm ? 'POST' : 'PUT',
        headers: isForm ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: isForm ? payload : JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update event');
    return data;
}

export async function apiDeleteParishEvent(id: number) {
    const res = await fetch(`/api/parish/events/${id}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete event');
    return data;
}

export async function apiRegisterParishEvent(id: number) {
    const res = await fetch(`/api/parish/events/${id}/register`, { method: 'POST', headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to register for event');
    return data;
}

export async function apiCancelParishEventRegistration(id: number) {
    const res = await fetch(`/api/parish/events/${id}/cancel-registration`, { method: 'POST', headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to cancel registration');
    return data;
}

// --- Module 8: Ministry Management APIs ---

export async function apiGetMinistries(): Promise<{ status: string; ministries: import('@/types/parish').MinistryRecord[] }> {
    const res = await fetch('/api/parish/ministries', { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load ministries');
    return data;
}

export async function apiCreateMinistry(payload: Record<string, any>) {
    const res = await fetch('/api/parish/ministries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create ministry');
    return data;
}

export async function apiUpdateMinistry(id: number, payload: Record<string, any>) {
    const res = await fetch(`/api/parish/ministries/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update ministry');
    return data;
}

export async function apiAddMinistryMember(ministryId: number, payload: { parishioner_id: string; role_in_ministry?: string; is_primary?: boolean }) {
    const res = await fetch(`/api/parish/ministries/${ministryId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to assign member');
    return data;
}

export async function apiRemoveMinistryMember(ministryId: number, parishionerId: string) {
    const res = await fetch(`/api/parish/ministries/${ministryId}/members/${encodeURIComponent(parishionerId)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to remove member');
    return data;
}

export async function apiTransferMinistryMember(ministryId: number, payload: { parishioner_id: string; target_ministry_id: number }) {
    const res = await fetch(`/api/parish/ministries/${ministryId}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to transfer member');
    return data;
}

// --- Module 10: Parish Reports & Analytics APIs ---

export async function apiGetParishAnalytics(): Promise<{ status: string } & import('@/types/parish').ParishAnalyticsData> {
    const res = await fetch('/api/parish/analytics/summary', { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load parish analytics');
    return data;
}

// --- Duplicate Detection, Safe Merge, Sacramental Records, QR Check-In & Notifications ---

export async function apiCheckDuplicates(payload: Record<string, unknown>): Promise<{
    success: boolean;
    has_duplicates: boolean;
    matches: import('@/types/parish').DuplicateParishionerMatch[];
}> {
    const res = await fetch('/api/parish/parishioners/check-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Duplicate check failed');
    return data;
}

export async function apiMergeParishioners(primaryId: string, duplicateId: string): Promise<{
    success: boolean;
    message: string;
    state: ParishState;
}> {
    const res = await fetch('/api/parish/parishioners/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ primary_id: primaryId, duplicate_id: duplicateId }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to merge records');
    return data;
}

export async function apiGetSacraments(parishionerId: string): Promise<{
    success: boolean;
    records: import('@/types/parish').SacramentalRecordItem[];
}> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(parishionerId)}/sacraments`, {
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load sacramental records');
    return data;
}

export async function apiCreateSacrament(parishionerId: string, formData: FormData): Promise<{
    success: boolean;
    message: string;
    record: import('@/types/parish').SacramentalRecordItem;
}> {
    const res = await fetch(`/api/parish/parishioners/${encodeURIComponent(parishionerId)}/sacraments`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to add sacramental record');
    return data;
}

export async function apiVerifySacrament(
    recordId: number,
    status: 'pending' | 'verified' | 'rejected',
    notes?: string
): Promise<{ success: boolean; message: string; record: import('@/types/parish').SacramentalRecordItem }> {
    const res = await fetch(`/api/parish/sacraments/${recordId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ verification_status: status, notes }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update verification status');
    return data;
}

export async function apiDeleteSacrament(recordId: number): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/parish/sacraments/${recordId}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete sacramental record');
    return data;
}

export async function apiCheckInByQr(qrToken: string, massId?: string): Promise<{
    success: boolean;
    message: string;
    record?: AttendanceRecord & { check_in_time?: string };
    parishioner?: { id: string; name: string; memberId: string; ministry: string };
    state?: ParishState;
}> {
    const res = await fetch('/api/parish/check-in/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ qr_token: qrToken, mass_id: massId || undefined }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'QR check-in failed');
    return data;
}

export async function apiMarkAllNotificationsRead(): Promise<{
    success: boolean;
    message: string;
    state: ParishState;
}> {
    const res = await fetch('/api/parish/notifications/read-all', {
        method: 'POST',
        headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to mark notifications read');
    return data;
}





