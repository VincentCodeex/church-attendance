import React, { useEffect, useState } from 'react';
import {
    Calendar,
    Clock,
    Plus,
    CheckCircle2,
    XCircle,
    AlertCircle,
    FileText,
    X,
    RefreshCw,
    SlidersHorizontal,
    Ban,
    UserCheck,
    MapPin,
} from 'lucide-react';
import { AppointmentRecord, AppointmentTypeRecord, AssignablePersonnel } from '@/types/parish';
import {
    apiAppointmentSelfAction,
    apiAssignAppointment,
    apiBlockAppointmentSlot,
    apiCheckAppointmentAvailability,
    apiCreateAppointment,
    apiGetAppointments,
    apiReviewAppointment,
    apiUpdateAppointmentType,
} from '@/lib/parish-api';

interface AppointmentManagementProps {
    canManage: boolean;
    defaultPhone?: string;
    autoOpenRequest?: boolean;
    onAutoOpenHandled?: () => void;
}

export const AppointmentManagement: React.FC<AppointmentManagementProps> = ({
    canManage,
    defaultPhone,
    autoOpenRequest = false,
    onAutoOpenHandled,
}) => {
    const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
    const [types, setTypes] = useState<AppointmentTypeRecord[]>([]);
    const [personnel, setPersonnel] = useState<AssignablePersonnel[]>([]);
    const [currentUserId, setCurrentUserId] = useState<number | null>(null);
    const [isParishPriest, setIsParishPriest] = useState(false);
    const [loading, setLoading] = useState(true);
    const [viewTab, setViewTab] = useState<'all' | 'assigned_to_me' | 'today' | 'upcoming' | 'completed' | 'history'>('all');
    const [statusFilter, setStatusFilter] = useState('All');
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Request Appointment Modal
    const [showBookModal, setShowBookModal] = useState(false);
    const [selectedTypeId, setSelectedTypeId] = useState<number>(0);
    const [selectedDate, setSelectedDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return d.toISOString().split('T')[0];
    });
    const [availableSlots, setAvailableSlots] = useState<Array<{ time: string; available: boolean; reason: string }>>([]);
    const [selectedTime, setSelectedTime] = useState('');
    const [dailyInfo, setDailyInfo] = useState<{ count: number; limit: number; reached: boolean } | null>(null);
    const [purpose, setPurpose] = useState('');
    const [location, setLocation] = useState('Parish Office');
    const [details, setDetails] = useState('');
    const [phone, setPhone] = useState(defaultPhone || '');
    const [docFile, setDocFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);

    // Review & Assign Modal
    const [reviewTarget, setReviewTarget] = useState<AppointmentRecord | null>(null);
    const [reviewStatus, setReviewStatus] = useState('approved');
    const [reviewAssigneeId, setReviewAssigneeId] = useState<string>('');
    const [reviewLocation, setReviewLocation] = useState('');
    const [reviewNotes, setReviewNotes] = useState('');
    const [suggestedDate, setSuggestedDate] = useState('');
    const [suggestedTime, setSuggestedTime] = useState('');

    // Quick Assign Modal
    const [assignTarget, setAssignTarget] = useState<AppointmentRecord | null>(null);
    const [assignPersonnelId, setAssignPersonnelId] = useState<string>('');
    const [assignLocation, setAssignLocation] = useState('');
    const [assignNotes, setAssignNotes] = useState('');

    // Admin Limits & Slot Block Modal
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [blockDate, setBlockDate] = useState('');
    const [blockTime, setBlockTime] = useState('ALL');
    const [blockNotes, setBlockNotes] = useState('');

    const loadAppointments = async () => {
        setLoading(true);
        try {
            const res = await apiGetAppointments();
            setAppointments(res.appointments || []);
            setTypes(res.types || []);
            setPersonnel(res.assignable_personnel || []);
            setCurrentUserId(res.current_user_id ?? null);
            setIsParishPriest(Boolean(res.is_parish_priest));
            if (res.types?.length > 0 && selectedTypeId === 0) {
                setSelectedTypeId(res.types[0].id);
            }
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Unable to load appointments.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAppointments();
    }, []);

    useEffect(() => {
        if (autoOpenRequest) {
            setShowBookModal(true);
            onAutoOpenHandled?.();
        }
    }, [autoOpenRequest]);

    useEffect(() => {
        if (!showBookModal || !selectedDate || !selectedTypeId) return;
        apiCheckAppointmentAvailability(selectedDate, selectedTypeId)
            .then((res) => {
                setAvailableSlots(res.slots || []);
                setDailyInfo({ count: res.daily_count, limit: res.daily_limit, reached: res.daily_limit_reached });
                const firstAvail = (res.slots || []).find((s) => s.available);
                setSelectedTime(firstAvail ? firstAvail.time : '');
            })
            .catch(() => setAvailableSlots([]));
    }, [showBookModal, selectedDate, selectedTypeId]);

    const handleSubmitBooking = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTime) {
            setFeedback({ type: 'error', text: 'Please select an available time slot.' });
            return;
        }
        setSubmitting(true);
        setFeedback(null);
        try {
            const fd = new FormData();
            fd.append('appointment_type_id', String(selectedTypeId));
            fd.append('appointment_date', selectedDate);
            fd.append('start_time', selectedTime);
            if (purpose.trim()) fd.append('purpose', purpose.trim());
            if (location.trim()) fd.append('location', location.trim());
            fd.append('details', details.trim());
            if (phone.trim()) fd.append('requester_phone', phone.trim());
            if (docFile) fd.append('document', docFile);

            const res = await apiCreateAppointment(fd);
            setFeedback({ type: 'success', text: res.message });
            setShowBookModal(false);
            setPurpose('');
            setDetails('');
            setDocFile(null);
            await loadAppointments();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Could not submit appointment request.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmitAssign = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!assignTarget || !assignPersonnelId) return;
        setSubmitting(true);
        setFeedback(null);
        try {
            const res = await apiAssignAppointment(assignTarget.id, {
                assigned_personnel_id: Number(assignPersonnelId),
                location: assignLocation.trim() || undefined,
                admin_notes: assignNotes.trim() || undefined,
            });
            setFeedback({ type: 'success', text: res.message });
            setAssignTarget(null);
            await loadAppointments();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Assignment failed.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmitReview = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reviewTarget) return;
        setSubmitting(true);
        setFeedback(null);
        try {
            const res = await apiReviewAppointment(reviewTarget.id, {
                status: reviewStatus,
                admin_notes: reviewNotes.trim(),
                suggested_date: suggestedDate || undefined,
                suggested_time: suggestedTime || undefined,
                assigned_personnel_id: reviewAssigneeId ? Number(reviewAssigneeId) : undefined,
                location: reviewLocation.trim() || undefined,
            });
            setFeedback({
                type: 'success',
                text: res.message + (res.email_sent ? ' Email notification sent to parishioner.' : ''),
            });
            setReviewTarget(null);
            await loadAppointments();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Review update failed.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleCancelOwn = async (a: AppointmentRecord) => {
        if (!confirm(`Cancel appointment ${a.reference_code}?`)) return;
        try {
            const res = await apiAppointmentSelfAction(a.id, { action: 'cancel' });
            setFeedback({ type: 'success', text: res.message });
            await loadAppointments();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Cancellation failed.' });
        }
    };

    const handleBlockSlot = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!blockDate) return;
        try {
            await apiBlockAppointmentSlot({ specific_date: blockDate, start_time: blockTime, notes: blockNotes });
            setFeedback({ type: 'success', text: `Blocked ${blockDate} (${blockTime}).` });
            setBlockDate('');
            setBlockNotes('');
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to block slot.' });
        }
    };

    const todayStr = new Date().toISOString().split('T')[0];
    const myAssignedCount = currentUserId
        ? appointments.filter((a) => a.assigned_personnel_id === currentUserId && !['completed', 'cancelled', 'rejected'].includes(a.status)).length
        : 0;

    const filtered = appointments.filter((a) => {
        if (statusFilter !== 'All' && a.status !== statusFilter) return false;
        if (viewTab === 'assigned_to_me') return currentUserId !== null && a.assigned_personnel_id === currentUserId;
        if (viewTab === 'today') return a.appointment_date === todayStr;
        if (viewTab === 'upcoming') return a.appointment_date >= todayStr && ['pending', 'under_review', 'approved', 'rescheduled'].includes(a.status);
        if (viewTab === 'completed') return a.status === 'completed';
        if (viewTab === 'history') return a.appointment_date < todayStr || ['completed', 'cancelled', 'rejected'].includes(a.status);
        return true;
    });

    const badgeColor = (s: string) => {
        switch (s) {
            case 'approved':
                return 'bg-emerald-50 text-emerald-800 border-emerald-200';
            case 'completed':
                return 'bg-blue-50 text-blue-800 border-blue-200';
            case 'pending':
                return 'bg-amber-50 text-amber-800 border-amber-200';
            case 'under_review':
                return 'bg-sky-50 text-sky-800 border-sky-200';
            case 'rescheduled':
                return 'bg-indigo-50 text-indigo-800 border-indigo-200';
            case 'rejected':
            case 'cancelled':
                return 'bg-rose-50 text-rose-800 border-rose-200';
            default:
                return 'bg-slate-100 text-slate-700 border-slate-200';
        }
    };

    const selectedTypeObj = types.find((t) => t.id === selectedTypeId);

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-extrabold text-slate-900 font-serif tracking-tight">
                        Appointments
                    </h2>
                    {isParishPriest && (
                        <span className="rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold">
                            Parish Priest Schedule
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {canManage && (
                        <button
                            type="button"
                            onClick={() => setShowSettingsModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                            <SlidersHorizontal className="size-3.5" />
                            <span>Limits &amp; Blocks</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowBookModal(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl btn-parish-primary px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                        <Plus className="size-4 text-amber-300" />
                        <span>Request Appointment</span>
                    </button>
                </div>
            </div>

            {feedback && (
                <div
                    className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 border ${
                        feedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : 'bg-rose-50 text-rose-900 border-rose-200'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        {feedback.type === 'success' ? <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> : <AlertCircle className="size-4 text-rose-600 shrink-0" />}
                        <span>{feedback.text}</span>
                    </div>
                    <button onClick={() => setFeedback(null)} className="cursor-pointer shrink-0"><X className="size-4" /></button>
                </div>
            )}

            {/* Status Counters (Responsive grid for mobile/tablet/desktop) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {(['pending', 'under_review', 'approved', 'rescheduled', 'completed', 'rejected', 'cancelled'] as const).map((s) => (
                    <button
                        key={s}
                        type="button"
                        onClick={() => setStatusFilter(statusFilter === s ? 'All' : s)}
                        className={`rounded-2xl p-3 text-left transition cursor-pointer glass-card glass-card-hover ${
                            statusFilter === s ? 'ring-2 ring-[#15284b]' : ''
                        }`}
                    >
                        <div className="text-[10px] font-bold uppercase text-slate-400 truncate">{s.replace('_', ' ')}</div>
                        <div className="text-xl font-black text-slate-900 mt-0.5">
                            {appointments.filter((a) => a.status === s).length}
                        </div>
                    </button>
                ))}
            </div>

            {/* Smart View Tabs (My Assigned, Today, Upcoming, Completed, History) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                        { key: 'all', label: canManage ? 'All Requests' : 'My Appointments' },
                        ...(canManage ? [{ key: 'assigned_to_me', label: `My Assigned (${myAssignedCount})` }] : []),
                        { key: 'today', label: 'Today' },
                        { key: 'upcoming', label: 'Upcoming' },
                        { key: 'completed', label: 'Completed' },
                        { key: 'history', label: 'History' },
                    ].map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setViewTab(tab.key as any)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                                viewTab === tab.key ? 'bg-[#15284b] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={loadAppointments}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                    <RefreshCw className="size-3.5" /> Refresh
                </button>
            </div>

            {/* Appointments List */}
            {loading ? (
                <div className="space-y-3">
                    {[1, 2].map((s) => (
                        <div key={s} className="rounded-2xl glass-card p-5 space-y-3">
                            <div className="h-4 w-40 rounded-lg parish-skeleton" />
                            <div className="h-12 w-full rounded-xl parish-skeleton" />
                        </div>
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                    <Calendar className="size-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No appointments in this view</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {filtered.map((a) => (
                        <div key={a.id} className="rounded-2xl glass-card glass-card-hover p-4 sm:p-5 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="space-y-1.5 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-[11px] font-extrabold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">
                                            {a.reference_code}
                                        </span>
                                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${badgeColor(a.status)}`}>
                                            {a.status.replace('_', ' ')}
                                        </span>
                                        <span className="font-bold text-sm text-slate-900 font-serif">{a.appointment_type_name}</span>
                                    </div>
                                    <div className="text-xs text-slate-600 flex items-center gap-x-3 gap-y-1 flex-wrap">
                                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                            <Calendar className="size-3.5 text-amber-600" /> {a.appointment_date}
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                            <Clock className="size-3.5 text-indigo-600" /> {a.start_time} {a.end_time ? `– ${a.end_time}` : ''}
                                        </span>
                                        {a.location && (
                                            <span className="inline-flex items-center gap-1 text-slate-600">
                                                <MapPin className="size-3.5 text-emerald-600" /> {a.location}
                                            </span>
                                        )}
                                        <span>Requester: <strong>{a.requester_name}</strong></span>
                                        {a.requester_phone && <span className="font-mono">{a.requester_phone}</span>}
                                    </div>
                                    {a.assigned_personnel_name && (
                                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                                            <UserCheck className="size-3.5 text-amber-700" />
                                            <span>
                                                {a.assigned_personnel_is_priest ? 'Assigned Parish Priest' : 'Assigned Personnel'}:{' '}
                                                {a.assigned_personnel_name}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                    {canManage && a.status !== 'completed' && a.status !== 'cancelled' && (
                                        <>
                                            {personnel.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setAssignTarget(a);
                                                        setAssignPersonnelId(a.assigned_personnel_id ? String(a.assigned_personnel_id) : String(personnel[0]?.id || ''));
                                                        setAssignLocation(a.location || 'Parish Rectory / Priest Office');
                                                        setAssignNotes(a.admin_notes || '');
                                                    }}
                                                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 cursor-pointer"
                                                >
                                                    <UserCheck className="size-3.5" /> Assign
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setReviewTarget(a);
                                                    setReviewStatus(a.status === 'pending' || a.status === 'under_review' ? 'approved' : 'completed');
                                                    setReviewAssigneeId(a.assigned_personnel_id ? String(a.assigned_personnel_id) : '');
                                                    setReviewLocation(a.location || 'Parish Office');
                                                    setReviewNotes(a.admin_notes || '');
                                                    setSuggestedDate(a.appointment_date);
                                                    setSuggestedTime(a.start_time);
                                                }}
                                                className="rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                            >
                                                Review
                                            </button>
                                        </>
                                    )}
                                    {!canManage && ['pending', 'under_review', 'approved', 'rescheduled'].includes(a.status) && (
                                        <button
                                            type="button"
                                            onClick={() => handleCancelOwn(a)}
                                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 cursor-pointer"
                                        >
                                            <XCircle className="size-3.5" /> Cancel
                                        </button>
                                    )}
                                </div>
                            </div>

                            {a.purpose && a.purpose !== a.appointment_type_name && (
                                <div className="text-xs font-semibold text-slate-800">
                                    Purpose: <span className="font-normal text-slate-600">{a.purpose}</span>
                                </div>
                            )}

                            <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100 whitespace-pre-line">
                                {a.details}
                            </p>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                {a.has_document && a.document_download_url && (
                                    <a
                                        href={a.document_download_url}
                                        className="inline-flex items-center gap-1.5 text-indigo-700 font-bold hover:underline"
                                    >
                                        <FileText className="size-3.5" /> Document: {a.document_name}
                                    </a>
                                )}
                                {a.admin_notes && (
                                    <div className="text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                                        <strong>Remarks:</strong> {a.admin_notes}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Request Appointment Modal */}
            {showBookModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop p-3 sm:p-4">
                    <div className="w-full max-w-lg rounded-3xl glass-modal p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Request Parish Appointment</h3>
                            <button onClick={() => setShowBookModal(false)} className="cursor-pointer p-1"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleSubmitBooking} className="space-y-3.5 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Appointment Type *</label>
                                <select
                                    value={selectedTypeId}
                                    onChange={(e) => setSelectedTypeId(Number(e.target.value))}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold"
                                >
                                    {types.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.name} ({t.duration_minutes} mins)
                                        </option>
                                    ))}
                                </select>
                                {selectedTypeObj?.required_documents_note && (
                                    <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-900">
                                        <strong>Required Documents:</strong> {selectedTypeObj.required_documents_note}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Preferred Date *</label>
                                    <input
                                        type="date"
                                        required
                                        min={todayStr}
                                        value={selectedDate}
                                        onChange={(e) => setSelectedDate(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 px-3 py-2"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Contact Phone</label>
                                    <input
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="09171234567"
                                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Purpose</label>
                                    <input
                                        type="text"
                                        value={purpose}
                                        onChange={(e) => setPurpose(e.target.value)}
                                        placeholder="e.g. Personal consultation"
                                        className="w-full rounded-xl border border-slate-300 px-3 py-2"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Location</label>
                                    <input
                                        type="text"
                                        value={location}
                                        onChange={(e) => setLocation(e.target.value)}
                                        placeholder="Parish Office"
                                        className="w-full rounded-xl border border-slate-300 px-3 py-2"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="font-bold text-slate-700">Available Time Slots *</label>
                                    {dailyInfo && (
                                        <span className="text-[10px] font-bold text-slate-500">
                                            Daily bookings: {dailyInfo.count}/{dailyInfo.limit}
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                    {availableSlots.map((slot) => (
                                        <button
                                            key={slot.time}
                                            type="button"
                                            disabled={!slot.available}
                                            onClick={() => setSelectedTime(slot.time)}
                                            className={`rounded-xl border px-2.5 py-2.5 text-xs font-bold transition ${
                                                !slot.available
                                                    ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                                                    : selectedTime === slot.time
                                                    ? 'bg-emerald-600 text-white border-emerald-600 cursor-pointer'
                                                    : 'bg-white text-slate-800 border-slate-300 hover:border-indigo-500 cursor-pointer'
                                            }`}
                                            title={slot.reason}
                                        >
                                            {slot.time}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Description / Details *</label>
                                <textarea
                                    required
                                    rows={3}
                                    value={details}
                                    onChange={(e) => setDetails(e.target.value)}
                                    placeholder="Provide details for your appointment request..."
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">
                                    Supporting Document (Optional &bull; Private Storage)
                                </label>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                    onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                                    className="w-full text-[11px]"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setShowBookModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting || !selectedTime}
                                    className="px-5 py-2 rounded-xl bg-[#15284b] text-white font-bold hover:bg-[#1d396a] disabled:opacity-50 cursor-pointer"
                                >
                                    {submitting ? 'Submitting...' : 'Submit Request'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Assign Personnel / Parish Priest Modal */}
            {assignTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop p-3 sm:p-4">
                    <div className="w-full max-w-md rounded-3xl glass-modal p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">
                                Assign Personnel &bull; {assignTarget.reference_code}
                            </h3>
                            <button onClick={() => setAssignTarget(null)} className="cursor-pointer p-1"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleSubmitAssign} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                                <div className="font-bold text-slate-900">{assignTarget.appointment_type_name}</div>
                                <div className="text-slate-600">{assignTarget.requester_name} &bull; {assignTarget.appointment_date} at {assignTarget.start_time}</div>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Assign To (Parish Priest / Staff) *</label>
                                <select
                                    required
                                    value={assignPersonnelId}
                                    onChange={(e) => setAssignPersonnelId(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold"
                                >
                                    <option value="">Select personnel...</option>
                                    {personnel.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} ({p.label})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Location</label>
                                <input
                                    type="text"
                                    value={assignLocation}
                                    onChange={(e) => setAssignLocation(e.target.value)}
                                    placeholder="Parish Rectory / Priest Office"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Assignment Remarks</label>
                                <textarea
                                    rows={2}
                                    value={assignNotes}
                                    onChange={(e) => setAssignNotes(e.target.value)}
                                    placeholder="Optional notes for the assigned priest or staff..."
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setAssignTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={submitting || !assignPersonnelId} className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold disabled:opacity-50 cursor-pointer">
                                    {submitting ? 'Assigning...' : 'Assign & Notify'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Review & Decision Modal */}
            {reviewTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop p-3 sm:p-4">
                    <div className="w-full max-w-md rounded-3xl glass-modal p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">
                                Review {reviewTarget.reference_code}
                            </h3>
                            <button onClick={() => setReviewTarget(null)} className="cursor-pointer p-1"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleSubmitReview} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                                <div className="font-bold text-slate-900">{reviewTarget.appointment_type_name}</div>
                                <div className="text-slate-600">{reviewTarget.requester_name} &bull; {reviewTarget.appointment_date} at {reviewTarget.start_time}</div>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Decision Status *</label>
                                <select value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold">
                                    <option value="under_review">Mark Under Review</option>
                                    <option value="approved">Approve &amp; Confirm</option>
                                    <option value="rescheduled">Reschedule / Suggest Alternative</option>
                                    <option value="completed">Mark Completed</option>
                                    <option value="rejected">Reject Request</option>
                                    <option value="cancelled">Cancel</option>
                                </select>
                            </div>
                            {personnel.length > 0 && (
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Assigned Parish Priest / Personnel</label>
                                    <select value={reviewAssigneeId} onChange={(e) => setReviewAssigneeId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                        <option value="">Unassigned</option>
                                        {personnel.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name} ({p.label})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Location</label>
                                <input type="text" value={reviewLocation} onChange={(e) => setReviewLocation(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            {reviewStatus === 'rescheduled' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">New Date</label>
                                        <input type="date" value={suggestedDate} onChange={(e) => setSuggestedDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">New Time</label>
                                        <select value={suggestedTime} onChange={(e) => setSuggestedTime(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                            {['08:30', '09:30', '10:30', '13:30', '14:30', '15:30', '16:30'].map((t) => (
                                                <option key={t} value={t}>{t}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Remarks (sent to parishioner)</label>
                                <textarea rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Instructions, documents to bring, or reason..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={submitting} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer">
                                    {submitting ? 'Updating...' : 'Save & Notify'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Admin Daily Limits & Block Dates Modal */}
            {showSettingsModal && canManage && (
                <div className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop p-3 sm:p-4">
                    <div className="w-full max-w-lg rounded-3xl glass-modal p-5 sm:p-6 space-y-5 max-h-[92dvh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Daily Limits &amp; Blocked Schedules</h3>
                            <button onClick={() => setShowSettingsModal(false)} className="cursor-pointer p-1"><X className="size-5 text-slate-400" /></button>
                        </div>

                        <div className="space-y-2 text-xs">
                            <div className="font-bold uppercase text-slate-500 text-[10px]">Daily Appointment Limits per Category</div>
                            {types.map((t) => (
                                <div key={t.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 gap-2">
                                    <span className="font-semibold text-slate-800">{t.name}</span>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <input
                                            type="number"
                                            min={1}
                                            max={50}
                                            defaultValue={t.daily_limit}
                                            onBlur={async (e) => {
                                                const val = Math.max(1, Number(e.target.value) || 5);
                                                if (val !== t.daily_limit) {
                                                    await apiUpdateAppointmentType(t.id, { daily_limit: val });
                                                    await loadAppointments();
                                                }
                                            }}
                                            className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center font-mono font-bold"
                                        />
                                        <span className="text-[10px] text-slate-400">/ day</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <form onSubmit={handleBlockSlot} className="space-y-3 text-xs pt-2 border-t border-slate-200">
                            <div className="font-bold uppercase text-slate-500 text-[10px] flex items-center gap-1">
                                <Ban className="size-3 text-rose-600" /> Block Unavailable Date / Time Slot
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input type="date" required value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2" />
                                <select value={blockTime} onChange={(e) => setBlockTime(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                    <option value="ALL">Entire Day</option>
                                    {['08:30', '09:30', '10:30', '13:30', '14:30', '15:30', '16:30'].map((t) => (
                                        <option key={t} value={t}>{t}</option>
                                    ))}
                                </select>
                            </div>
                            <input value={blockNotes} onChange={(e) => setBlockNotes(e.target.value)} placeholder="Reason (e.g. Diocesan Clergy Retreat)" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            <button type="submit" className="w-full rounded-xl bg-rose-600 hover:bg-rose-700 text-white py-2.5 font-bold cursor-pointer">
                                Block Selected Schedule
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
