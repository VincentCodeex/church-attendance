import React, { useState, useEffect, useCallback } from 'react';
import {
    Activity,
    AlertCircle,
    ArrowRight,
    Bell,
    Calendar,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    FileText,
    Filter,
    Key,
    Mail,
    Play,
    Plus,
    RefreshCw,
    Search,
    Send,
    Server,
    Settings,
    Shield,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    Edit3,
    UserCheck,
    Users,
    X,
    Info,
    AlertTriangle,
} from 'lucide-react';
import {
    AutomationOverviewData,
    AutomationRecipientRecord,
    AutomationSettingsRecord,
    EmailLogRecord,
    MinistryType,
} from '@/types/parish';
import {
    apiGetAutomationOverview,
    apiUpdateAutomationSettings,
    apiGetAutomationRecipients,
    apiStoreAutomationRecipient,
    apiUpdateAutomationRecipient,
    apiDeleteAutomationRecipient,
    apiGetEmailLogs,
    apiTriggerReport,
    apiSendTestEmail,
    apiCheckSmtpStatus,
    apiUpdateSmtpConfig,
} from '@/lib/parish-api';

interface AutomationManagementProps {
    canManage: boolean;
    userEmail?: string;
}

export const AutomationManagement: React.FC<AutomationManagementProps> = ({ canManage, userEmail }) => {
    // Top-level Navigation inside Automation Section
    const [activeTab, setActiveTab] = useState<'overview' | 'email-config' | 'schedules' | 'recipients' | 'history'>('overview');

    // Data States
    const [overview, setOverview] = useState<AutomationOverviewData | null>(null);
    const [recipients, setRecipients] = useState<AutomationRecipientRecord[]>([]);
    const [emailLogs, setEmailLogs] = useState<EmailLogRecord[]>([]);
    const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0, per_page: 15 });

    // Loading & Feedback
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

    // Filters for Email History
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [typeFilter, setTypeFilter] = useState('all');

    // Settings Edit State
    const [settingsForm, setSettingsForm] = useState<Partial<AutomationSettingsRecord>>({});
    const [settingsSaving, setSettingsSaving] = useState(false);

    // Test Email Modal / Form State
    const [testEmailDestination, setTestEmailDestination] = useState(userEmail || '');
    const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);

    // Recipient Modal State
    const [showRecipientModal, setShowRecipientModal] = useState(false);
    const [editingRecipient, setEditingRecipient] = useState<AutomationRecipientRecord | null>(null);
    const [recipientFormData, setRecipientFormData] = useState({
        name: '',
        email: '',
        role_type: 'ministry_leader' as 'super_admin' | 'admin' | 'coordinator' | 'ministry_leader' | 'staff',
        ministry: 'Altar Server',
        receive_daily: false,
        receive_weekly: true,
        receive_monthly: true,
        receive_reminders: true,
        receive_admin_alerts: false,
        is_active: true,
    });

    // Confirmation Modal State for Manual Report Generation
    const [confirmAction, setConfirmAction] = useState<{
        type: 'daily' | 'weekly' | 'monthly';
        title: string;
        description: string;
    } | null>(null);

    // Error Detail Dialog State
    const [selectedErrorLog, setSelectedErrorLog] = useState<EmailLogRecord | null>(null);

    // Fetch Overview Data
    const loadOverview = useCallback(async () => {
        try {
            const data = await apiGetAutomationOverview();
            setOverview(data);
            if (data.settings) {
                setSettingsForm(data.settings);
            }
        } catch (err: unknown) {
            console.error('Failed to load automation overview', err);
        }
    }, []);

    // Fetch Recipients
    const loadRecipients = useCallback(async () => {
        try {
            const res = await apiGetAutomationRecipients();
            setRecipients(res.recipients);
        } catch (err: unknown) {
            console.error('Failed to load recipients', err);
        }
    }, []);

    // Fetch Email Logs
    const loadLogs = useCallback(async (page = 1) => {
        try {
            const res = await apiGetEmailLogs({
                search: searchQuery,
                status: statusFilter,
                type: typeFilter,
                page,
                per_page: 15,
            });
            setEmailLogs(res.logs.data);
            setPagination({
                current_page: res.logs.current_page,
                last_page: res.logs.last_page,
                total: res.logs.total,
                per_page: res.logs.per_page,
            });
        } catch (err: unknown) {
            console.error('Failed to load email logs', err);
        }
    }, [searchQuery, statusFilter, typeFilter]);

    // Initial Load
    useEffect(() => {
        const fetchAll = async () => {
            setLoading(true);
            await Promise.all([loadOverview(), loadRecipients(), loadLogs(1)]);
            setLoading(false);
        };
        fetchAll();
    }, [loadOverview, loadRecipients, loadLogs]);

    // Re-fetch logs when filter changes
    useEffect(() => {
        const timer = setTimeout(() => {
            loadLogs(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery, statusFilter, typeFilter, loadLogs]);

    // Save Schedule Settings
    const handleSaveSettings = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setSettingsSaving(true);
        setFeedback(null);
        try {
            const res = await apiUpdateAutomationSettings(settingsForm);
            setFeedback({ type: 'success', message: res.message || 'Automation schedule settings saved!' });
            await loadOverview();
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: (err as Error).message || 'Failed to save settings' });
        } finally {
            setSettingsSaving(false);
        }
    };

    // Trigger Manual Report
    const handleTriggerReport = async (type: 'daily' | 'weekly' | 'monthly') => {
        setActionLoading(true);
        setFeedback(null);
        setConfirmAction(null);
        try {
            const res = await apiTriggerReport(type);
            setFeedback({
                type: 'success',
                message: `${res.message} (${res.recipients_count} recipients queued)`,
            });
            await loadOverview();
            await loadLogs(1);
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: (err as Error).message || `Failed to trigger ${type} report` });
        } finally {
            setActionLoading(false);
        }
    };

    // Send Test Email
    const handleSendTestEmail = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSendingTestEmail(true);
        setFeedback(null);
        try {
            const res = await apiSendTestEmail(testEmailDestination);
            setFeedback({ type: 'success', message: res.message });
            await loadOverview();
            await loadLogs(1);
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: (err as Error).message || 'Test email failed' });
        } finally {
            setIsSendingTestEmail(false);
        }
    };

    // SMTP Configuration Modal State & Handlers
    const [showSmtpEditModal, setShowSmtpEditModal] = useState(false);
    const [smtpFormData, setSmtpFormData] = useState({
        mailer: 'smtp',
        host: 'smtp.gmail.com',
        port: 587,
        encryption: 'tls',
        username: '',
        password: '',
        from_address: '',
        from_name: 'Our Lady of Fatima Parish',
    });
    const [isSavingSmtp, setIsSavingSmtp] = useState(false);

    const handleOpenSmtpEdit = () => {
        if (overview?.smtp) {
            setSmtpFormData({
                mailer: overview.smtp.mailer === 'log' ? 'smtp' : overview.smtp.mailer,
                host: overview.smtp.host && overview.smtp.host !== '127.0.0.1' ? overview.smtp.host : 'smtp.gmail.com',
                port: overview.smtp.port || 587,
                encryption: overview.smtp.encryption || 'tls',
                username: overview.smtp.from_address && overview.smtp.from_address !== 'hello@example.com' ? overview.smtp.from_address : '',
                password: '',
                from_address: overview.smtp.from_address && overview.smtp.from_address !== 'hello@example.com' ? overview.smtp.from_address : '',
                from_name: overview.smtp.from_name && overview.smtp.from_name !== 'Laravel' ? overview.smtp.from_name : 'Our Lady of Fatima Parish',
            });
        }
        setShowSmtpEditModal(true);
    };

    const handleSaveSmtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSavingSmtp(true);
        try {
            const res = await apiUpdateSmtpConfig(smtpFormData);
            if (overview) {
                setOverview({ ...overview, smtp: res.smtp });
            }
            setFeedback({
                type: res.smtp.connected ? 'success' : 'info',
                message: res.message + (res.smtp.connected ? ' Socket connected successfully!' : ''),
            });
            setShowSmtpEditModal(false);
        } catch (err: any) {
            setFeedback({
                type: 'error',
                message: err.message || 'Failed to update SMTP configuration.',
            });
        } finally {
            setIsSavingSmtp(false);
        }
    };

    // Live Check SMTP
    const handleRefreshSmtp = async () => {
        setActionLoading(true);
        try {
            const res = await apiCheckSmtpStatus();
            if (overview) {
                setOverview({ ...overview, smtp: res.smtp });
            }
            setFeedback({
                type: res.smtp.connected ? 'success' : 'error',
                message: `SMTP Status: ${res.smtp.status_message}`,
            });
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: 'Failed to verify SMTP socket connection' });
        } finally {
            setActionLoading(false);
        }
    };

    // Open Recipient Modal for Create
    const handleOpenCreateRecipient = () => {
        setEditingRecipient(null);
        setRecipientFormData({
            name: '',
            email: '',
            role_type: 'ministry_leader',
            ministry: 'Altar Server',
            receive_daily: false,
            receive_weekly: true,
            receive_monthly: true,
            receive_reminders: true,
            receive_admin_alerts: false,
            is_active: true,
        });
        setShowRecipientModal(true);
    };

    // Open Recipient Modal for Edit
    const handleOpenEditRecipient = (rec: AutomationRecipientRecord) => {
        setEditingRecipient(rec);
        setRecipientFormData({
            name: rec.name,
            email: rec.email,
            role_type: rec.role_type,
            ministry: rec.ministry,
            receive_daily: rec.receive_daily,
            receive_weekly: rec.receive_weekly,
            receive_monthly: rec.receive_monthly,
            receive_reminders: rec.receive_reminders,
            receive_admin_alerts: rec.receive_admin_alerts,
            is_active: rec.is_active,
        });
        setShowRecipientModal(true);
    };

    // Save Recipient
    const handleSaveRecipient = async (e: React.FormEvent) => {
        e.preventDefault();
        setActionLoading(true);
        setFeedback(null);
        try {
            if (editingRecipient) {
                await apiUpdateAutomationRecipient(editingRecipient.id, recipientFormData);
                setFeedback({ type: 'success', message: `Recipient '${recipientFormData.name}' updated successfully.` });
            } else {
                await apiStoreAutomationRecipient(recipientFormData);
                setFeedback({ type: 'success', message: `Recipient '${recipientFormData.name}' added successfully.` });
            }
            setShowRecipientModal(false);
            await loadRecipients();
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: (err as Error).message || 'Failed to save recipient' });
        } finally {
            setActionLoading(false);
        }
    };

    // Delete Recipient
    const handleDeleteRecipient = async (rec: AutomationRecipientRecord) => {
        if (!confirm(`Are you sure you want to remove ${rec.name} (${rec.email}) from automated reports?`)) {
            return;
        }
        setActionLoading(true);
        try {
            await apiDeleteAutomationRecipient(rec.id);
            setFeedback({ type: 'success', message: `Recipient '${rec.name}' removed.` });
            await loadRecipients();
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: (err as Error).message || 'Failed to delete recipient' });
        } finally {
            setActionLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header & Section Title */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-extrabold tracking-widest uppercase text-amber-700 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">
                            SANCTUARY ENGINE
                        </span>
                        <span className="text-xs font-semibold text-slate-500">Asia/Manila Timezone</span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 font-serif tracking-tight mt-1 flex items-center gap-2.5">
                        <Activity className="size-6 text-amber-600" />
                        AUTOMATION &amp; EMAIL MANAGEMENT
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                        Automated attendance summaries, daily/weekly/monthly reports, Gmail SMTP dispatch, and liturgical activity reminders.
                    </p>
                </div>

                {/* Quick Actions Bar */}
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={() => setConfirmAction({
                            type: 'daily',
                            title: 'Generate Daily Attendance Report',
                            description: 'This will compile today’s attendance records, calculate ministry totals, and dispatch report emails to authorized recipients.',
                        })}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                        title="Run daily report automation now"
                    >
                        <Play className="size-3 text-amber-400" />
                        Trigger Daily
                    </button>
                    <button
                        onClick={() => setConfirmAction({
                            type: 'weekly',
                            title: 'Generate Weekly Pastoral Bulletin',
                            description: 'This will compile attendance frequencies across all ministries, detect low-attendance ministers, and dispatch weekly reports.',
                        })}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                        title="Run weekly report automation now"
                    >
                        <Calendar className="size-3 text-indigo-200" />
                        Trigger Weekly
                    </button>
                    <button
                        onClick={() => setConfirmAction({
                            type: 'monthly',
                            title: 'Generate Monthly Comprehensive Audit',
                            description: 'This will generate full monthly statistics, ministry rankings, and email reports to church administrators.',
                        })}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                        title="Run monthly report automation now"
                    >
                        <FileText className="size-3 text-emerald-200" />
                        Trigger Monthly
                    </button>
                </div>
            </div>

            {/* Feedback Alert */}
            {feedback && (
                <div
                    className={`flex items-start gap-3 p-4 rounded-lg text-xs font-medium border ${
                        feedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : feedback.type === 'error'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                    }`}
                >
                    {feedback.type === 'success' ? (
                        <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                        <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">{feedback.message}</div>
                    <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {/* Sub-Navigation Tabs */}
            <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto text-xs font-semibold">
                <button
                    onClick={() => setActiveTab('overview')}
                    className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition ${
                        activeTab === 'overview'
                            ? 'border-amber-600 text-amber-700 font-bold'
                            : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Activity className="size-4" />
                    Overview
                </button>
                <button
                    onClick={() => setActiveTab('email-config')}
                    className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition ${
                        activeTab === 'email-config'
                            ? 'border-amber-600 text-amber-700 font-bold'
                            : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Mail className="size-4" />
                    Email &amp; SMTP Configuration
                </button>
                <button
                    onClick={() => setActiveTab('schedules')}
                    className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition ${
                        activeTab === 'schedules'
                            ? 'border-amber-600 text-amber-700 font-bold'
                            : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Clock className="size-4" />
                    Schedule Management
                </button>
                <button
                    onClick={() => setActiveTab('recipients')}
                    className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition ${
                        activeTab === 'recipients'
                            ? 'border-amber-600 text-amber-700 font-bold'
                            : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Users className="size-4" />
                    Authorized Recipients ({recipients.length})
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition ${
                        activeTab === 'history'
                            ? 'border-amber-600 text-amber-700 font-bold'
                            : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <FileText className="size-4" />
                    Email History &amp; Logs
                </button>
            </div>

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
                <div className="space-y-6">
                    {/* Status Highlights Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* Overall Automation Status */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                                <span>Automation Pipeline</span>
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    overview?.overall_status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                                }`}>
                                    <span className={`size-1.5 rounded-full ${overview?.overall_status === 'Active' ? 'bg-emerald-600 animate-pulse' : 'bg-slate-400'}`} />
                                    {overview?.overall_status || 'Active'}
                                </span>
                            </div>
                            <div className="text-xl font-bold text-slate-900 font-serif">Laravel Task Scheduler</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                <Clock className="size-3 text-slate-400" />
                                Asia/Manila: {overview?.server_time || 'Synchronized'}
                            </div>
                        </div>

                        {/* Total Emails Sent */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                                <span>Delivered Emails</span>
                                <CheckCircle2 className="size-4 text-emerald-600" />
                            </div>
                            <div className="text-2xl font-black text-emerald-700">{overview?.counters.total_processed ?? 0}</div>
                            <div className="text-[11px] text-slate-500">Successfully dispatched to SMTP</div>
                        </div>

                        {/* Failed Deliveries */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                                <span>Failed Deliveries</span>
                                <AlertCircle className="size-4 text-rose-600" />
                            </div>
                            <div className="text-2xl font-black text-rose-700">{overview?.counters.total_failed ?? 0}</div>
                            <div className="text-[11px] text-slate-500">Handled by failed job infrastructure</div>
                        </div>

                        {/* SMTP Status */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                                <span>SMTP Connection</span>
                                <Server className="size-4 text-amber-600" />
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className={`size-2 rounded-full ${overview?.smtp.connected ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                <span className="text-sm font-bold text-slate-900 truncate">
                                    {overview?.smtp.mailer?.toUpperCase()} ({overview?.smtp.host})
                                </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                                {overview?.smtp.from_address}
                            </div>
                        </div>
                    </div>

                    {/* Scheduled Automations Table */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <div>
                                <h3 className="font-bold text-sm text-slate-900 font-serif">Scheduled Operations &amp; Cronjob Status</h3>
                                <p className="text-xs text-slate-500">Automated jobs executed every minute by Windows Task Scheduler / Cron</p>
                            </div>
                            <button
                                onClick={loadOverview}
                                className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 p-1.5 rounded-lg hover:bg-slate-100"
                            >
                                <RefreshCw className="size-3.5" />
                                Refresh
                            </button>
                        </div>

                        <div className="divide-y divide-slate-100 text-xs">
                            {/* Daily Report */}
                            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-900">Daily Attendance Summary</span>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                            overview?.schedules.daily.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {overview?.schedules.daily.enabled ? 'ENABLED' : 'DISABLED'}
                                        </span>
                                    </div>
                                    <div className="text-slate-600">
                                        Runs daily at <strong className="text-slate-900">{overview?.schedules.daily.time || '21:00'}</strong> &bull; Calculates ministry percentages, on-time checkins, and missed duties.
                                    </div>
                                </div>
                                <div className="text-right sm:shrink-0 space-y-0.5">
                                    <div className="text-slate-400 text-[11px]">Last Run: {overview?.schedules.daily.last_run || 'Not executed yet'}</div>
                                    <div className="text-amber-700 font-semibold text-[11px]">Next Due: {overview?.schedules.daily.next_run || 'Pending schedule'}</div>
                                </div>
                            </div>

                            {/* Weekly Report */}
                            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-900">Weekly Pastoral Bulletin</span>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                            overview?.schedules.weekly.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {overview?.schedules.weekly.enabled ? 'ENABLED' : 'DISABLED'}
                                        </span>
                                    </div>
                                    <div className="text-slate-600">
                                        Runs weekly on day <strong className="text-slate-900">{overview?.schedules.weekly.day === 1 ? 'Monday' : `Day ${overview?.schedules.weekly.day}`}</strong> at <strong className="text-slate-900">{overview?.schedules.weekly.time || '08:00'}</strong> &bull; Audits individual member frequency and identifies low attendance.
                                    </div>
                                </div>
                                <div className="text-right sm:shrink-0 space-y-0.5">
                                    <div className="text-slate-400 text-[11px]">Last Run: {overview?.schedules.weekly.last_run || 'Not executed yet'}</div>
                                    <div className="text-amber-700 font-semibold text-[11px]">Next Due: {overview?.schedules.weekly.next_run || 'Pending schedule'}</div>
                                </div>
                            </div>

                            {/* Monthly Report */}
                            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-900">Monthly Comprehensive Audit</span>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                            overview?.schedules.monthly.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {overview?.schedules.monthly.enabled ? 'ENABLED' : 'DISABLED'}
                                        </span>
                                    </div>
                                    <div className="text-slate-600">
                                        Runs monthly on the <strong className="text-slate-900">{overview?.schedules.monthly.day || 1}st</strong> at <strong className="text-slate-900">{overview?.schedules.monthly.time || '08:00'}</strong> &bull; Compiles monthly compliance rankings and pastoral reports.
                                    </div>
                                </div>
                                <div className="text-right sm:shrink-0 space-y-0.5">
                                    <div className="text-slate-400 text-[11px]">Last Run: {overview?.schedules.monthly.last_run || 'Not executed yet'}</div>
                                    <div className="text-amber-700 font-semibold text-[11px]">Next Due: {overview?.schedules.monthly.next_run || 'Pending schedule'}</div>
                                </div>
                            </div>

                            {/* Activity Reminders */}
                            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-900">Upcoming Liturgical Activity Reminders</span>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                            overview?.schedules.reminders.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {overview?.schedules.reminders.enabled ? 'ENABLED' : 'DISABLED'}
                                        </span>
                                    </div>
                                    <div className="text-slate-600">
                                        Scans celebrations <strong className="text-slate-900">{overview?.schedules.reminders.hours_before || 24} hours</strong> ahead &bull; Dispatches reminder emails to assigned ministers.
                                    </div>
                                </div>
                                <div className="text-right sm:shrink-0 space-y-0.5">
                                    <div className="text-slate-400 text-[11px]">Last Run: {overview?.schedules.reminders.last_run || 'Not executed yet'}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: EMAIL & SMTP CONFIGURATION */}
            {activeTab === 'email-config' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* SMTP Configuration Card */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-bold text-base text-slate-900 font-serif">SMTP Transport Configuration</h3>
                                <p className="text-xs text-slate-500">Live settings loaded securely from environment (.env)</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleOpenSmtpEdit}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                                >
                                    <Key className="size-3.5" />
                                    Configure Gmail SMTP
                                </button>
                                <button
                                    onClick={handleRefreshSmtp}
                                    disabled={actionLoading}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
                                >
                                    <RefreshCw className={`size-3.5 ${actionLoading ? 'animate-spin' : ''}`} />
                                    Test Handshake
                                </button>
                            </div>
                        </div>

                        {/* Local Mode Warning Banner */}
                        {overview?.smtp.mailer === 'log' && (
                            <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
                                <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-amber-800">
                                    <AlertTriangle className="size-4 text-amber-600 shrink-0" />
                                    Local Log Mode Active &bull; No Real Emails Sent to Inboxes
                                </div>
                                <p className="text-xs leading-relaxed text-amber-800/90">
                                    Outgoing emails and verification codes are currently written to <code className="bg-amber-100 px-1 py-0.5 rounded text-[11px] font-mono">storage/logs/laravel.log</code>. Parishioners will not receive emails in their actual Gmail inbox until you connect your Gmail SMTP credentials.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleOpenSmtpEdit}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                                >
                                    <Key className="size-3.5" />
                                    Connect Gmail SMTP Credentials Now
                                </button>
                            </div>
                        )}

                        {/* Status Callout */}
                        <div className={`p-4 rounded-lg text-xs font-medium border flex items-start gap-3 ${
                            overview?.smtp.connected
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}>
                            {overview?.smtp.connected ? (
                                <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
                            ) : (
                                <AlertTriangle className="size-5 text-amber-600 shrink-0" />
                            )}
                            <div>
                                <div className="font-bold">Socket Connectivity: {overview?.smtp.status_message}</div>
                                <div className="text-[11px] mt-0.5 opacity-90">
                                    Transport credentials are held strictly on the server and verified via protected background workers.
                                </div>
                            </div>
                        </div>

                        {/* Parameter List */}
                        <div className="space-y-3 text-xs">
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">Mailer Driver</span>
                                <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                                    {overview?.smtp.mailer}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">SMTP Server Host</span>
                                <span className="font-mono text-slate-800 font-semibold">{overview?.smtp.host}</span>
                            </div>
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">SMTP Port</span>
                                <span className="font-mono text-slate-800 font-semibold">{overview?.smtp.port}</span>
                            </div>
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">Encryption Type</span>
                                <span className="font-mono text-slate-800 font-semibold uppercase">{overview?.smtp.encryption}</span>
                            </div>
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">Sender Email Address (From)</span>
                                <span className="font-semibold text-slate-900">{overview?.smtp.from_address}</span>
                            </div>
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">Sender Name</span>
                                <span className="font-semibold text-slate-900">{overview?.smtp.from_name}</span>
                            </div>
                            <div className="flex items-center justify-between py-2">
                                <span className="text-slate-500 font-medium">Authentication Credentials</span>
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                    <ShieldCheck className="size-4" />
                                    {overview?.smtp.has_password ? 'Configured (Encrypted App Password)' : 'Local Mode'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Test Email Feature */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
                        <div>
                            <h3 className="font-bold text-base text-slate-900 font-serif">Send Test Automation Email</h3>
                            <p className="text-xs text-slate-500">
                                Verify end-to-end SMTP mail dispatch and review the formatted email template in your inbox.
                            </p>
                        </div>

                        <form onSubmit={handleSendTestEmail} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                    Recipient Email Address
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={testEmailDestination}
                                    onChange={(e) => setTestEmailDestination(e.target.value)}
                                    placeholder="e.g. parish.priest@example.com"
                                    className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                                <p className="text-[11px] text-slate-500 mt-1">
                                    A diagnostics report will be generated and dispatched immediately to this address.
                                </p>
                            </div>

                            <button
                                type="submit"
                                disabled={isSendingTestEmail || !testEmailDestination}
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs transition disabled:opacity-50"
                            >
                                <Send className={`size-4 ${isSendingTestEmail ? 'animate-pulse' : ''}`} />
                                {isSendingTestEmail ? 'Dispatching Test Email...' : 'Send Test Automation Email'}
                            </button>
                        </form>

                        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-600 space-y-1.5">
                            <div className="font-bold text-slate-800 flex items-center gap-1.5">
                                <Info className="size-4 text-slate-500" />
                                Gmail SMTP App Password Guide
                            </div>
                            <p className="text-[11px] leading-relaxed">
                                To use Gmail, generate a 16-character <strong>App Password</strong> in your Google Account security settings and set it as <code className="bg-slate-200 px-1 rounded">MAIL_PASSWORD</code> in <code className="bg-slate-200 px-1 rounded">.env</code>.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 3: SCHEDULE MANAGEMENT */}
            {activeTab === 'schedules' && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
                    <form onSubmit={handleSaveSettings} className="space-y-6">
                        <div className="border-b border-slate-100 pb-4">
                            <h3 className="font-bold text-base text-slate-900 font-serif">Report Delivery Schedules</h3>
                            <p className="text-xs text-slate-500">Configure delivery frequency, schedule times, and automated reminder triggers</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Daily Report Settings */}
                            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-bold text-sm text-slate-900">Daily Attendance Summary</div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settingsForm.daily_report_enabled)}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, daily_report_enabled: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                                    </label>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Automatically generates today’s attendance percentages and flags unrecorded duty absences.
                                </p>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                                        Dispatch Time (Asia/Manila)
                                    </label>
                                    <input
                                        type="time"
                                        value={settingsForm.daily_report_time || '21:00'}
                                        onChange={(e) => setSettingsForm({ ...settingsForm, daily_report_time: e.target.value })}
                                        className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    />
                                </div>
                            </div>

                            {/* Weekly Report Settings */}
                            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-bold text-sm text-slate-900">Weekly Pastoral Bulletin</div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settingsForm.weekly_report_enabled)}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, weekly_report_enabled: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                                    </label>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Calculates attendance frequencies for each minister, ranking ministries and highlighting low-frequency members.
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Day of Week</label>
                                        <select
                                            value={settingsForm.weekly_report_day ?? 1}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, weekly_report_day: Number(e.target.value) })}
                                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                        >
                                            <option value={1}>Monday</option>
                                            <option value={2}>Tuesday</option>
                                            <option value={3}>Wednesday</option>
                                            <option value={4}>Thursday</option>
                                            <option value={5}>Friday</option>
                                            <option value={6}>Saturday</option>
                                            <option value={0}>Sunday</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Time</label>
                                        <input
                                            type="time"
                                            value={settingsForm.weekly_report_time || '08:00'}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, weekly_report_time: e.target.value })}
                                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Monthly Report Settings */}
                            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-bold text-sm text-slate-900">Monthly Comprehensive Audit</div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settingsForm.monthly_report_enabled)}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, monthly_report_enabled: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                                    </label>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Comprehensive review of attendance consistency and ministry compliance across the entire month.
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Day of Month</label>
                                        <select
                                            value={settingsForm.monthly_report_day ?? 1}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, monthly_report_day: Number(e.target.value) })}
                                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                        >
                                            {[1, 2, 5, 15, 28].map((d) => (
                                                <option key={d} value={d}>{d === 1 ? '1st of Month' : `${d}th of Month`}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Time</label>
                                        <input
                                            type="time"
                                            value={settingsForm.monthly_report_time || '08:00'}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, monthly_report_time: e.target.value })}
                                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Liturgical Activity Reminders */}
                            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-bold text-sm text-slate-900">Liturgical Duty Reminders</div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settingsForm.activity_reminders_enabled)}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, activity_reminders_enabled: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                                    </label>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Dispatches email reminders to ministers scheduled in upcoming Mass celebrations.
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Advance Notice</label>
                                        <select
                                            value={settingsForm.activity_reminder_hours_before ?? 24}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, activity_reminder_hours_before: Number(e.target.value) })}
                                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                        >
                                            <option value={12}>12 Hours Ahead</option>
                                            <option value={24}>24 Hours Ahead (1 Day)</option>
                                            <option value={48}>48 Hours Ahead (2 Days)</option>
                                            <option value={72}>72 Hours Ahead (3 Days)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Check Time</label>
                                        <input
                                            type="time"
                                            value={settingsForm.activity_reminder_time || '07:00'}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, activity_reminder_time: e.target.value })}
                                            className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Safe Development / Testing Mode */}
                        <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <ShieldAlert className="size-4 text-amber-700" />
                                    <span className="font-bold text-sm text-slate-900">Safe Testing Mode (Development Sandbox)</span>
                                </div>
                                <p className="text-xs text-slate-600">
                                    When enabled, all automated emails are safely rerouted to a test recipient to prevent accidental emails to parishioners during development or testing.
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <input
                                    type="email"
                                    placeholder="test-recipient@example.com"
                                    value={settingsForm.test_email_recipient || ''}
                                    onChange={(e) => setSettingsForm({ ...settingsForm, test_email_recipient: e.target.value })}
                                    className="text-xs px-3 py-1.5 rounded-lg border border-amber-300 bg-white"
                                />
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(settingsForm.safe_testing_mode)}
                                        onChange={(e) => setSettingsForm({ ...settingsForm, safe_testing_mode: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                                </label>
                            </div>
                        </div>

                        {/* Save Button */}
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={settingsSaving}
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-xs transition"
                            >
                                <Check className="size-4 text-amber-400" />
                                {settingsSaving ? 'Saving Configurations...' : 'Save Schedule Settings'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* TAB 4: AUTHORIZED RECIPIENTS */}
            {activeTab === 'recipients' && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                        <div>
                            <h3 className="font-bold text-sm text-slate-900 font-serif">Configured Automated Report Recipients</h3>
                            <p className="text-xs text-slate-500">
                                Super Admins receive parish-wide reports. Ministry leaders receive reports scoped solely to their ministry.
                            </p>
                        </div>
                        <button
                            onClick={handleOpenCreateRecipient}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                        >
                            <Plus className="size-3.5" />
                            Add Recipient
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
                                <tr>
                                    <th className="py-3 px-4">Recipient Name</th>
                                    <th className="py-3 px-4">Email</th>
                                    <th className="py-3 px-4">Role Tier</th>
                                    <th className="py-3 px-4">Ministry Scope</th>
                                    <th className="py-3 px-4 text-center">Subscribed Reports</th>
                                    <th className="py-3 px-4 text-center">Status</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {recipients.map((rec) => (
                                    <tr key={rec.id} className="hover:bg-slate-50/60 transition">
                                        <td className="py-3 px-4 font-bold text-slate-900">
                                            {rec.name}
                                        </td>
                                        <td className="py-3 px-4 text-slate-600 font-mono">
                                            {rec.email}
                                        </td>
                                        <td className="py-3 px-4">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                rec.role_type === 'super_admin'
                                                    ? 'bg-purple-100 text-purple-800'
                                                    : rec.role_type === 'admin' || rec.role_type === 'coordinator'
                                                    ? 'bg-indigo-100 text-indigo-800'
                                                    : rec.role_type === 'ministry_leader'
                                                    ? 'bg-amber-100 text-amber-800'
                                                    : 'bg-slate-100 text-slate-700'
                                            }`}>
                                                {rec.role_type.replace('_', ' ')}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 font-semibold text-slate-700">
                                            {rec.ministry === 'All' ? (
                                                <span className="text-emerald-700 font-bold">Entire Parish (All Ministries)</span>
                                            ) : (
                                                <span className="text-amber-800 font-medium">{rec.ministry} Only</span>
                                            )}
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                {rec.receive_daily && <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold" title="Daily">D</span>}
                                                {rec.receive_weekly && <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold" title="Weekly">W</span>}
                                                {rec.receive_monthly && <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold" title="Monthly">M</span>}
                                                {rec.receive_reminders && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold" title="Reminders">R</span>}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                rec.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                                            }`}>
                                                {rec.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    onClick={() => handleOpenEditRecipient(rec)}
                                                    className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                                    title="Edit recipient"
                                                >
                                                    <Edit3 className="size-3.5" />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteRecipient(rec)}
                                                    className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                                                    title="Remove recipient"
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 5: EMAIL HISTORY & LOGS */}
            {activeTab === 'history' && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h3 className="font-bold text-sm text-slate-900 font-serif">Email Delivery Audit Trail</h3>
                            <p className="text-xs text-slate-500">Live records of all automated reports and notifications dispatched by background queue workers</p>
                        </div>

                        {/* Search & Filters */}
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="relative">
                                <Search className="size-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Search recipient or subject..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 w-52 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>

                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300"
                            >
                                <option value="all">All Statuses</option>
                                <option value="sent">Sent</option>
                                <option value="queued">Queued</option>
                                <option value="failed">Failed</option>
                            </select>

                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300"
                            >
                                <option value="all">All Report Types</option>
                                <option value="daily_report">Daily Reports</option>
                                <option value="weekly_report">Weekly Bulletins</option>
                                <option value="monthly_report">Monthly Audits</option>
                                <option value="activity_reminder">Duty Reminders</option>
                                <option value="test_email">Test Emails</option>
                            </select>
                        </div>
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto border border-slate-100 rounded-lg">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
                                <tr>
                                    <th className="py-2.5 px-3">Recipient</th>
                                    <th className="py-2.5 px-3">Subject</th>
                                    <th className="py-2.5 px-3">Report Type</th>
                                    <th className="py-2.5 px-3">Date / Time</th>
                                    <th className="py-2.5 px-3 text-center">Delivery Status</th>
                                    <th className="py-2.5 px-3 text-right">Details</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {emailLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-8 text-center text-slate-400">
                                            No email history records found matching filter criteria.
                                        </td>
                                    </tr>
                                ) : (
                                    emailLogs.map((log) => (
                                        <tr key={log.id} className="hover:bg-slate-50/60 transition">
                                            <td className="py-2.5 px-3">
                                                <div className="font-semibold text-slate-900">{log.recipient_name || log.recipient_email}</div>
                                                <div className="text-[11px] text-slate-400 font-mono">{log.recipient_email}</div>
                                            </td>
                                            <td className="py-2.5 px-3 font-medium text-slate-800 max-w-xs truncate">
                                                {log.subject}
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                    log.email_type === 'daily_report'
                                                        ? 'bg-blue-100 text-blue-800'
                                                        : log.email_type === 'weekly_report'
                                                        ? 'bg-indigo-100 text-indigo-800'
                                                        : log.email_type === 'monthly_report'
                                                        ? 'bg-emerald-100 text-emerald-800'
                                                        : log.email_type === 'activity_reminder'
                                                        ? 'bg-amber-100 text-amber-800'
                                                        : 'bg-slate-100 text-slate-700'
                                                }`}>
                                                    {log.email_type.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                                                {log.sent_at || log.created_at}
                                            </td>
                                            <td className="py-2.5 px-3 text-center">
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                    log.status === 'sent'
                                                        ? 'bg-emerald-100 text-emerald-800'
                                                        : log.status === 'failed'
                                                        ? 'bg-rose-100 text-rose-800'
                                                        : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                    {log.status === 'sent' && <Check className="size-3 text-emerald-600" />}
                                                    {log.status === 'failed' && <AlertCircle className="size-3 text-rose-600" />}
                                                    {log.status.toUpperCase()}
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-right">
                                                {log.error_message ? (
                                                    <button
                                                        onClick={() => setSelectedErrorLog(log)}
                                                        className="text-[11px] font-bold text-rose-600 hover:text-rose-800 underline"
                                                    >
                                                        View Error
                                                    </button>
                                                ) : (
                                                    <span className="text-[11px] text-slate-400">Verified</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {pagination.last_page > 1 && (
                        <div className="flex items-center justify-between text-xs text-slate-600 pt-2">
                            <div>
                                Page {pagination.current_page} of {pagination.last_page} ({pagination.total} total logs)
                            </div>
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => loadLogs(pagination.current_page - 1)}
                                    disabled={pagination.current_page <= 1}
                                    className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40"
                                >
                                    Previous
                                </button>
                                <button
                                    onClick={() => loadLogs(pagination.current_page + 1)}
                                    disabled={pagination.current_page >= pagination.last_page}
                                    className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40"
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* MODAL: ADD / EDIT RECIPIENT */}
            {showRecipientModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-base text-slate-900 font-serif">
                                {editingRecipient ? 'Edit Authorized Recipient' : 'Add Authorized Recipient'}
                            </h3>
                            <button onClick={() => setShowRecipientModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X className="size-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveRecipient} className="space-y-4 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 uppercase mb-1">Full Name</label>
                                <input
                                    type="text"
                                    required
                                    value={recipientFormData.name}
                                    onChange={(e) => setRecipientFormData({ ...recipientFormData, name: e.target.value })}
                                    placeholder="e.g. Maria Santos"
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 uppercase mb-1">Email Address</label>
                                <input
                                    type="email"
                                    required
                                    value={recipientFormData.email}
                                    onChange={(e) => setRecipientFormData({ ...recipientFormData, email: e.target.value })}
                                    placeholder="e.g. coordinator@fatimaparish.ph"
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 uppercase mb-1">Role Tier</label>
                                    <select
                                        value={recipientFormData.role_type}
                                        onChange={(e) => setRecipientFormData({ ...recipientFormData, role_type: e.target.value as any })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    >
                                        <option value="super_admin">Super Administrator</option>
                                        <option value="coordinator">Church Administrator (PPC)</option>
                                        <option value="ministry_leader">Ministry Leader</option>
                                        <option value="staff">Sanctuary Staff</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 uppercase mb-1">Ministry Scope</label>
                                    <select
                                        value={recipientFormData.ministry}
                                        onChange={(e) => setRecipientFormData({ ...recipientFormData, ministry: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    >
                                        <option value="All">All Ministries (Parish-Wide)</option>
                                        <option value="Altar Server">Ministry of Altar Servers</option>
                                        <option value="Choir">Choir</option>
                                        <option value="Lector & Commentator">Readers / Lectors</option>
                                        <option value="Lourdes">Lourdes</option>
                                        <option value="SocCom">SOCOM</option>
                                        <option value="LML">Lay Ministers (LML)</option>
                                        <option value="Usher">Usher</option>
                                        <option value="Pianist & Organist">Pianist & Organist</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-2 pt-2 border-t border-slate-100">
                                <label className="block font-bold text-slate-700 uppercase">Subscribed Report Types</label>
                                <div className="grid grid-cols-2 gap-2 text-slate-700">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={recipientFormData.receive_daily}
                                            onChange={(e) => setRecipientFormData({ ...recipientFormData, receive_daily: e.target.checked })}
                                            className="rounded text-amber-600 focus:ring-amber-500"
                                        />
                                        <span>Daily Attendance Report</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={recipientFormData.receive_weekly}
                                            onChange={(e) => setRecipientFormData({ ...recipientFormData, receive_weekly: e.target.checked })}
                                            className="rounded text-amber-600 focus:ring-amber-500"
                                        />
                                        <span>Weekly Pastoral Bulletin</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={recipientFormData.receive_monthly}
                                            onChange={(e) => setRecipientFormData({ ...recipientFormData, receive_monthly: e.target.checked })}
                                            className="rounded text-amber-600 focus:ring-amber-500"
                                        />
                                        <span>Monthly Comprehensive Audit</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={recipientFormData.receive_reminders}
                                            onChange={(e) => setRecipientFormData({ ...recipientFormData, receive_reminders: e.target.checked })}
                                            className="rounded text-amber-600 focus:ring-amber-500"
                                        />
                                        <span>Liturgical Duty Reminders</span>
                                    </label>
                                </div>
                            </div>

                            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={recipientFormData.is_active}
                                        onChange={(e) => setRecipientFormData({ ...recipientFormData, is_active: e.target.checked })}
                                        className="rounded text-amber-600 focus:ring-amber-500"
                                    />
                                    <span className="font-semibold text-slate-800">Active (Include in Automated Runs)</span>
                                </label>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowRecipientModal(false)}
                                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 font-semibold"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={actionLoading}
                                        className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                                    >
                                        {actionLoading ? 'Saving...' : 'Save Recipient'}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: MANUAL RUN CONFIRMATION */}
            {confirmAction && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                                <Play className="size-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-base text-slate-900 font-serif">{confirmAction.title}</h3>
                                <p className="text-xs text-slate-500">Manual Task Automation Dispatch</p>
                            </div>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed">
                            {confirmAction.description}
                        </p>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                onClick={() => setConfirmAction(null)}
                                className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => handleTriggerReport(confirmAction.type)}
                                disabled={actionLoading}
                                className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                            >
                                {actionLoading ? 'Queueing Jobs...' : 'Confirm & Run Automation'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: VIEW ERROR DETAILS */}
            {selectedErrorLog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
                                <AlertCircle className="size-5" />
                                <span>Email Delivery Failure Details</span>
                            </div>
                            <button onClick={() => setSelectedErrorLog(null)} className="text-slate-400 hover:text-slate-600">
                                <X className="size-5" />
                            </button>
                        </div>

                        <div className="space-y-2 text-xs">
                            <div>
                                <span className="text-slate-500 font-medium">Recipient: </span>
                                <span className="font-bold text-slate-900">{selectedErrorLog.recipient_email}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 font-medium">Subject: </span>
                                <span className="font-semibold text-slate-800">{selectedErrorLog.subject}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 font-medium">Timestamp: </span>
                                <span className="text-slate-600">{selectedErrorLog.sent_at || selectedErrorLog.created_at}</span>
                            </div>
                            <div className="pt-2">
                                <span className="text-slate-500 font-bold uppercase tracking-wider block mb-1">Error Message</span>
                                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 font-mono text-[11px] leading-relaxed break-all">
                                    {selectedErrorLog.error_message || 'No detailed error message captured.'}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end pt-2 border-t border-slate-100">
                            <button
                                onClick={() => setSelectedErrorLog(null)}
                                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: CONFIGURE GMAIL SMTP CREDENTIALS */}
            {showSmtpEditModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2">
                                <div className="size-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
                                    <Key className="size-4" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base text-slate-900 font-serif">Configure Gmail SMTP Credentials</h3>
                                    <p className="text-[11px] text-slate-500">Enable real inbox delivery for verification emails and reports</p>
                                </div>
                            </div>
                            <button onClick={() => setShowSmtpEditModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                                <X className="size-5" />
                            </button>
                        </div>

                        {/* Google App Password Guide Notice */}
                        <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs space-y-2 text-indigo-950">
                            <div className="font-bold flex items-center gap-1.5 text-indigo-900">
                                <Info className="size-4 text-indigo-600 shrink-0" />
                                <span>How to obtain a Google App Password (Required by Gmail):</span>
                            </div>
                            <ol className="list-decimal pl-4 space-y-1 text-[11px] text-indigo-900/90 leading-relaxed">
                                <li>Open your Google Account at <a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer" className="underline font-semibold text-indigo-700">myaccount.google.com/security</a></li>
                                <li>Ensure <strong>2-Step Verification</strong> is enabled on your Gmail account.</li>
                                <li>Go to <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="underline font-semibold text-indigo-700">App Passwords</a> and create an app password (e.g. <em>Church System</em>).</li>
                                <li>Copy the <strong>16-letter passcode</strong> and paste it into the password field below.</li>
                            </ol>
                        </div>

                        <form onSubmit={handleSaveSmtp} className="space-y-4 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 uppercase mb-1">Mailer Driver</label>
                                <select
                                    value={smtpFormData.mailer}
                                    onChange={(e) => setSmtpFormData({ ...smtpFormData, mailer: e.target.value })}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                                >
                                    <option value="smtp">SMTP (Real Email Delivery to Inboxes)</option>
                                    <option value="log">Log (Local File Only &bull; storage/logs/laravel.log)</option>
                                </select>
                            </div>

                            {smtpFormData.mailer === 'smtp' && (
                                <>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block font-bold text-slate-700 uppercase mb-1">SMTP Host</label>
                                            <input
                                                type="text"
                                                required
                                                value={smtpFormData.host}
                                                onChange={(e) => setSmtpFormData({ ...smtpFormData, host: e.target.value })}
                                                placeholder="smtp.gmail.com"
                                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block font-bold text-slate-700 uppercase mb-1">Port</label>
                                            <input
                                                type="number"
                                                required
                                                value={smtpFormData.port}
                                                onChange={(e) => setSmtpFormData({ ...smtpFormData, port: parseInt(e.target.value) || 587 })}
                                                placeholder="587"
                                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block font-bold text-slate-700 uppercase mb-1">Gmail Sender Address (Username)</label>
                                        <input
                                            type="email"
                                            required
                                            value={smtpFormData.username}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setSmtpFormData({
                                                    ...smtpFormData,
                                                    username: val,
                                                    from_address: smtpFormData.from_address ? smtpFormData.from_address : val,
                                                });
                                            }}
                                            placeholder="e.g. yourparish@gmail.com"
                                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        />
                                        <div className="text-[10px] text-slate-400 mt-0.5">Your official Google account or church Gmail address</div>
                                    </div>

                                    <div>
                                        <label className="block font-bold text-slate-700 uppercase mb-1">Google App Password (16 characters)</label>
                                        <input
                                            type="password"
                                            value={smtpFormData.password}
                                            onChange={(e) => setSmtpFormData({ ...smtpFormData, password: e.target.value })}
                                            placeholder={overview?.smtp.has_password ? '•••••••••••••••• (Leave blank to keep existing)' : 'Enter 16-character app password'}
                                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono tracking-wider"
                                        />
                                        <div className="text-[10px] text-slate-400 mt-0.5">Spaces are automatically stripped upon saving</div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block font-bold text-slate-700 uppercase mb-1">From Email Address</label>
                                            <input
                                                type="email"
                                                required
                                                value={smtpFormData.from_address}
                                                onChange={(e) => setSmtpFormData({ ...smtpFormData, from_address: e.target.value })}
                                                placeholder="e.g. yourparish@gmail.com"
                                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block font-bold text-slate-700 uppercase mb-1">Sender Name</label>
                                            <input
                                                type="text"
                                                required
                                                value={smtpFormData.from_name}
                                                onChange={(e) => setSmtpFormData({ ...smtpFormData, from_name: e.target.value })}
                                                placeholder="Our Lady of Fatima Parish"
                                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </div>
                                    </div>
                                </>
                            )}

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowSmtpEditModal(false)}
                                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingSmtp}
                                    className="px-5 py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {isSavingSmtp ? (
                                        <>
                                            <RefreshCw className="size-3.5 animate-spin" />
                                            <span>Saving &amp; Testing...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="size-3.5" />
                                            <span>Save &amp; Connect SMTP</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
