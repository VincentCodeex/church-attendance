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
} from 'lucide-react';
import { AppointmentRecord, AppointmentTypeRecord } from '@/types/parish';
import { isNotBlank, isValidPhPhone, sanitizeDigits, todayIsoDate } from '@/lib/validation';
import { PaginationBar } from '@/components/parish/pagination-bar';
import {
    apiAppointmentSelfAction,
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
}

export const AppointmentManagement: React.FC<AppointmentManagementProps> = ({ canManage, defaultPhone }) => {
    const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
    const [types, setTypes] = useState<AppointmentTypeRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('All');
    const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 10;
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Request Appointment Modal (Parishioner & Admin)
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
    const [details, setDetails] = useState('');
    const [phone, setPhone] = useState(defaultPhone || '');
    const [docFile, setDocFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);

    // Admin Review Modal
    const [reviewTarget, setReviewTarget] = useState<AppointmentRecord | null>(null);
    const [reviewStatus, setReviewStatus] = useState('approved');
    const [reviewNotes, setReviewNotes] = useState('');
    const [suggestedDate, setSuggestedDate] = useState('');
    const [suggestedTime, setSuggestedTime] = useState('');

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
        if (!showBookModal || !selectedDate || !selectedTypeId) return;
        apiCheckAppointmentAvailability(selectedDate, selectedTypeId)
            .then((res) => {
                setAvailableSlots(res.slots || []);
                setDailyInfo({ count: res.daily_count, limit: res.daily_limit, reached: res.daily_limit_reached });
                const firstAvail = (res.slots || []).find((s) => s.available);
                setSelectedTime(firstAvail ? firstAvail.time : '');
            })
            .catch(() => {
                setAvailableSlots([]);
            });
    }, [showBookModal, selectedDate, selectedTypeId]);

    const handleSubmitBooking = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        if (!selectedDate || selectedDate < todayIsoDate()) {
            setFeedback({ type: 'error', text: 'Please select today or a future date.' });
            return;
        }
        if (!selectedTime) {
            setFeedback({ type: 'error', text: 'Please select an available time slot.' });
            return;
        }
        if (!isNotBlank(details)) {
            setFeedback({ type: 'error', text: 'Please enter the appointment details or purpose.' });
            return;
        }
        const cleanPhone = sanitizeDigits(phone, 11);
        if (cleanPhone && !isValidPhPhone(cleanPhone)) {
            setFeedback({ type: 'error', text: 'Contact phone must be an 11-digit Philippine mobile number starting with 09.' });
            return;
        }
        setSubmitting(true);
        try {
            const fd = new FormData();
            fd.append('appointment_type_id', String(selectedTypeId));
            fd.append('appointment_date', selectedDate);
            fd.append('start_time', selectedTime);
            fd.append('details', details.trim());
            if (cleanPhone) fd.append('requester_phone', cleanPhone);
            if (docFile) fd.append('document', docFile);

            const res = await apiCreateAppointment(fd);
            setFeedback({ type: 'success', text: res.message });
            setShowBookModal(false);
            setDetails('');
            setDocFile(null);
            await loadAppointments();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Could not submit appointment request.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmitReview = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reviewTarget) return;
        setSubmitting(true);
        try {
            const res = await apiReviewAppointment(reviewTarget.id, {
                status: reviewStatus,
                admin_notes: reviewNotes.trim(),
                suggested_date: suggestedDate || undefined,
                suggested_time: suggestedTime || undefined,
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
        if (!blockDate || blockDate < todayIsoDate()) {
            setFeedback({ type: 'error', text: 'Select today or a future date to block.' });
            return;
        }
        try {
            await apiBlockAppointmentSlot({ specific_date: blockDate, start_time: blockTime, notes: blockNotes.trim() });
            setFeedback({ type: 'success', text: `Blocked ${blockDate} (${blockTime}).` });
            setBlockDate('');
            setBlockNotes('');
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to block slot.' });
        }
    };

    const todayStr = todayIsoDate();
    const filtered = appointments.filter((a) => {
        if (statusFilter !== 'All' && a.status !== statusFilter) return false;
        if (periodFilter === 'today') return a.appointment_date === todayStr;
        if (periodFilter === 'week') {
            const diff = (new Date(a.appointment_date).getTime() - new Date(todayStr).getTime()) / (86400 * 1000);
            return diff >= -1 && diff <= 7;
        }
        if (periodFilter === 'month') {
            return a.appointment_date.slice(0, 7) === todayStr.slice(0, 7);
        }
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

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedAppointments = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 font-serif tracking-tight">
                        Appointments
                    </h2>
                    <p className="text-xs text-slate-500">
                        {filtered.length} {canManage ? 'requests' : 'appointments'}
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {canManage && (
                        <button
                            type="button"
                            onClick={() => setShowSettingsModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                            <SlidersHorizontal className="size-3.5" />
                            <span>Limits &amp; Blocked Dates</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowBookModal(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                    >
                        <Plus className="size-4" />
                        <span>Request Appointment</span>
                    </button>
                </div>
            </div>

            {feedback && (
                <div
                    className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between border ${
                        feedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : 'bg-rose-50 text-rose-900 border-rose-200'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        {feedback.type === 'success' ? <CheckCircle2 className="size-4 text-emerald-600" /> : <AlertCircle className="size-4 text-rose-600" />}
                        <span>{feedback.text}</span>
                    </div>
                    <button onClick={() => setFeedback(null)} className="cursor-pointer"><X className="size-4" /></button>
                </div>
            )}

            {/* Status Counters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {(['pending', 'approved', 'rescheduled', 'completed', 'rejected', 'cancelled'] as const).map((s) => (
                    <button
                        key={s}
                        type="button"
                        onClick={() => setStatusFilter(statusFilter === s ? 'All' : s)}
                        className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                            statusFilter === s ? 'ring-2 ring-[#15284b] border-[#15284b] bg-slate-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                    >
                        <div className="text-[10px] font-bold uppercase text-slate-400">{s}</div>
                        <div className="text-xl font-black text-slate-900 mt-0.5">
                            {appointments.filter((a) => a.status === s).length}
                        </div>
                    </button>
                ))}
            </div>

            {/* Filters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                    {(['all', 'today', 'week', 'month'] as const).map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setPeriodFilter(p)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                                periodFilter === p ? 'bg-[#15284b] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {p === 'all' ? 'All Dates' : p === 'today' ? 'Today' : p === 'week' ? 'Next 7 Days' : 'This Month'}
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
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                    Loading appointments...
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                    <Calendar className="size-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No appointment requests in this view</p>
                    <p className="text-xs text-slate-500">Click "Request Appointment" to book Baptism, Wedding, Blessing, or Parish Office services.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {paginatedAppointments.map((a) => (
                        <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-[11px] font-extrabold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">
                                            {a.reference_code}
                                        </span>
                                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${badgeColor(a.status)}`}>
                                            {a.status}
                                        </span>
                                        <span className="font-bold text-sm text-slate-900 font-serif">{a.appointment_type_name}</span>
                                    </div>
                                    <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                            <Calendar className="size-3.5 text-amber-600" /> {a.appointment_date}
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                            <Clock className="size-3.5 text-indigo-600" /> {a.start_time} {a.end_time ? `– ${a.end_time}` : ''}
                                        </span>
                                        <span>Requester: <strong>{a.requester_name}</strong></span>
                                        {a.requester_phone && <span className="font-mono">{a.requester_phone}</span>}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    {canManage && a.status !== 'completed' && a.status !== 'cancelled' && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setReviewTarget(a);
                                                setReviewStatus(a.status === 'pending' ? 'approved' : 'completed');
                                                setReviewNotes(a.admin_notes || '');
                                                setSuggestedDate(a.appointment_date);
                                                setSuggestedTime(a.start_time);
                                            }}
                                            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                        >
                                            Review / Update
                                        </button>
                                    )}
                                    {!canManage && ['pending', 'approved', 'rescheduled'].includes(a.status) && (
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

                            <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100 whitespace-pre-line">
                                {a.details}
                            </p>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                {a.has_document && a.document_download_url && (
                                    <a
                                        href={a.document_download_url}
                                        className="inline-flex items-center gap-1.5 text-indigo-700 font-bold hover:underline"
                                    >
                                        <FileText className="size-3.5" /> Protected Document: {a.document_name}
                                    </a>
                                )}
                                {a.admin_notes && (
                                    <div className="text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                                        <strong>Parish Office Note:</strong> {a.admin_notes}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                    <PaginationBar
                        currentPage={safePage}
                        totalItems={filtered.length}
                        pageSize={pageSize}
                        onPageChange={setCurrentPage}
                    />
                </div>
            )}

            {/* Request Appointment Modal */}
            {showBookModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh] overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-[#15284b] text-amber-300 flex items-center justify-center">
                                    <Calendar className="size-4.5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 tracking-tight">Request Appointment</h3>
                                    <p className="text-xs text-slate-500">Select service, date, and available time slot</p>
                                </div>
                            </div>
                            <button onClick={() => setShowBookModal(false)} className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><X className="size-4.5" /></button>
                        </div>
                        <form onSubmit={handleSubmitBooking} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                                <div>
                                    <label className="parish-label">Appointment Category <span className="text-rose-500">*</span></label>
                                    <select
                                        value={selectedTypeId}
                                        onChange={(e) => setSelectedTypeId(Number(e.target.value))}
                                        className="parish-select"
                                    >
                                        {types.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {t.name} ({t.duration_minutes} mins)
                                            </option>
                                        ))}
                                    </select>
                                    {selectedTypeObj?.required_documents_note && (
                                        <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900">
                                            <strong>Required:</strong> {selectedTypeObj.required_documents_note}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="parish-label">Preferred Date <span className="text-rose-500">*</span></label>
                                        <input
                                            type="date"
                                            required
                                            min={todayStr}
                                            value={selectedDate}
                                            onChange={(e) => setSelectedDate(e.target.value)}
                                            className="parish-input"
                                        />
                                    </div>
                                    <div>
                                        <label className="parish-label">Contact Mobile</label>
                                        <input
                                            type="tel"
                                            inputMode="numeric"
                                            maxLength={11}
                                            value={phone}
                                            onChange={(e) => setPhone(sanitizeDigits(e.target.value, 11))}
                                            placeholder="09171234567"
                                            className="parish-input font-mono"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs font-semibold text-slate-700">Available Time Slots <span className="text-rose-500">*</span></label>
                                        {dailyInfo && (
                                            <span className="text-[11px] font-medium text-slate-500">
                                                {dailyInfo.count}/{dailyInfo.limit} booked today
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
                                                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                                    !slot.available
                                                        ? 'bg-slate-50 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                                                        : selectedTime === slot.time
                                                        ? 'bg-[#15284b] text-white border-[#15284b] shadow-xs cursor-pointer'
                                                        : 'bg-white text-slate-800 border-slate-200 hover:border-[#15284b]/50 hover:bg-slate-50 cursor-pointer'
                                                }`}
                                                title={slot.reason}
                                            >
                                                {slot.time}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="parish-label">Details / Purpose <span className="text-rose-500">*</span></label>
                                    <textarea
                                        required
                                        rows={3}
                                        value={details}
                                        onChange={(e) => setDetails(e.target.value)}
                                        placeholder="Describe your request, names involved, or address for blessings..."
                                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:outline-none focus:ring-4 focus:ring-[#15284b]/10"
                                    />
                                </div>

                                <div>
                                    <label className="parish-label">Supporting Document (Optional)</label>
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                        onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                                        className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-600"
                                    />
                                </div>
                            </div>

                            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
                                <button type="button" onClick={() => setShowBookModal(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting || !selectedTime}
                                    className="px-5 py-2.5 rounded-xl bg-[#15284b] text-xs font-semibold text-white hover:bg-[#1d396a] disabled:opacity-50 cursor-pointer shadow-xs"
                                >
                                    {submitting ? 'Submitting...' : 'Submit Request'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Admin Review Modal */}
            {reviewTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">
                                Review {reviewTarget.reference_code}
                            </h3>
                            <button onClick={() => setReviewTarget(null)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleSubmitReview} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                                <div className="font-bold text-slate-900">{reviewTarget.appointment_type_name}</div>
                                <div className="text-slate-600">{reviewTarget.requester_name} &bull; {reviewTarget.appointment_date} at {reviewTarget.start_time}</div>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Decision Status *</label>
                                <select value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold">
                                    <option value="approved">Approve &amp; Confirm</option>
                                    <option value="rescheduled">Reschedule / Suggest Alternative</option>
                                    <option value="completed">Mark Completed</option>
                                    <option value="rejected">Reject Request</option>
                                    <option value="cancelled">Cancel</option>
                                </select>
                            </div>
                            {reviewStatus === 'rescheduled' && (
                                <div className="grid grid-cols-2 gap-2">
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
                                <label className="block font-bold text-slate-700 mb-1">Parish Office Notes (sent to parishioner)</label>
                                <textarea rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Instructions, documents to bring, or reason..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={submitting} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer">
                                    {submitting ? 'Updating...' : 'Save Decision & Notify'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Admin Daily Limits & Block Dates Modal */}
            {showSettingsModal && canManage && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Daily Limits &amp; Blocked Schedules</h3>
                            <button onClick={() => setShowSettingsModal(false)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
                        </div>

                        <div className="space-y-2 text-xs">
                            <div className="font-bold uppercase text-slate-500 text-[10px]">Daily Appointment Limits per Category</div>
                            {types.map((t) => (
                                <div key={t.id} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                                    <span className="font-semibold text-slate-800">{t.name}</span>
                                    <div className="flex items-center gap-2">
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
                            <div className="grid grid-cols-2 gap-2">
                                <input type="date" required min={todayStr} value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2" />
                                <select value={blockTime} onChange={(e) => setBlockTime(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                    <option value="ALL">Entire Day</option>
                                    {['08:30', '09:30', '10:30', '13:30', '14:30', '15:30', '16:30'].map((t) => (
                                        <option key={t} value={t}>{t}</option>
                                    ))}
                                </select>
                            </div>
                            <input value={blockNotes} onChange={(e) => setBlockNotes(e.target.value)} placeholder="Reason (e.g. Diocesan Clergy Retreat)" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            <button type="submit" className="w-full rounded-xl bg-rose-600 hover:bg-rose-700 text-white py-2 font-bold cursor-pointer">
                                Block Selected Schedule
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
