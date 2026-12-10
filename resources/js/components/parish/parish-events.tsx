import React, { useEffect, useState } from 'react';
import {
    Calendar,
    Clock,
    MapPin,
    Plus,
    Users,
    CheckCircle2,
    AlertCircle,
    X,
    ChevronLeft,
    ChevronRight,
    Trash2,
} from 'lucide-react';
import { ParishEventRecord } from '@/types/parish';
import { isNotBlank, todayIsoDate } from '@/lib/validation';
import { PaginationBar } from '@/components/parish/pagination-bar';
import {
    apiCancelParishEventRegistration,
    apiCreateParishEvent,
    apiDeleteParishEvent,
    apiGetParishEvents,
    apiRegisterParishEvent,
} from '@/lib/parish-api';

interface ParishEventsProps {
    canManage: boolean;
}

export const ParishEvents: React.FC<ParishEventsProps> = ({ canManage }) => {
    const [events, setEvents] = useState<ParishEventRecord[]>([]);
    const [masses, setMasses] = useState<any[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
    const [currentMonth, setCurrentMonth] = useState(() => new Date());
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 8;
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Create Event Modal
    const [showModal, setShowModal] = useState(false);
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('Parish Fiesta');
    const [description, setDescription] = useState('');
    const [eventDate, setEventDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [startTime, setStartTime] = useState('09:00 AM');
    const [endTime, setEndTime] = useState('12:00 PM');
    const [location, setLocation] = useState('Our Lady of Fatima Parish Church');
    const [organizerName, setOrganizerName] = useState('');
    const [ministriesInput, setMinistriesInput] = useState<string[]>([]);
    const [allowReg, setAllowReg] = useState(true);
    const [maxParticipants, setMaxParticipants] = useState('');
    const [isPublic, setIsPublic] = useState(true);
    const [saving, setSaving] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await apiGetParishEvents();
            setEvents(res.events || []);
            setMasses(res.masses || []);
            setCategories(res.categories || []);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to load parish calendar.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleCreateEvent = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        const timeRegex = /^\d{1,2}:\d{2}(\s?(AM|PM))?$/i;
        if (!isNotBlank(title) || title.trim().length < 3) {
            setFeedback({ type: 'error', text: 'Event title must be at least 3 characters.' });
            return;
        }
        if (!eventDate) {
            setFeedback({ type: 'error', text: 'Please select a valid event date.' });
            return;
        }
        if (!timeRegex.test(startTime.trim())) {
            setFeedback({ type: 'error', text: 'Start time must use HH:MM or HH:MM AM/PM format.' });
            return;
        }
        if (endTime.trim() && !timeRegex.test(endTime.trim())) {
            setFeedback({ type: 'error', text: 'End time must use HH:MM or HH:MM AM/PM format.' });
            return;
        }
        if (maxParticipants !== '') {
            const cap = Number(maxParticipants);
            if (!Number.isInteger(cap) || cap < 1 || cap > 5000) {
                setFeedback({ type: 'error', text: 'Max participants must be a whole number between 1 and 5,000.' });
                return;
            }
        }
        setSaving(true);
        try {
            const res = await apiCreateParishEvent({
                title: title.trim(),
                category,
                description: description.trim(),
                event_date: eventDate,
                start_time: startTime.trim(),
                end_time: endTime.trim() || null,
                location: location.trim(),
                organizer_name: organizerName.trim() || undefined,
                participating_ministries: ministriesInput,
                allow_registration: allowReg,
                max_participants: maxParticipants ? Number(maxParticipants) : null,
                is_public: isPublic,
            });
            setFeedback({ type: 'success', text: res.message });
            setShowModal(false);
            setTitle('');
            setDescription('');
            await loadData();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to create event.' });
        } finally {
            setSaving(false);
        }
    };

    const handleToggleRegistration = async (ev: ParishEventRecord) => {
        try {
            const res = ev.is_registered
                ? await apiCancelParishEventRegistration(ev.id)
                : await apiRegisterParishEvent(ev.id);
            setFeedback({ type: 'success', text: res.message });
            await loadData();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Action failed.' });
        }
    };

    const handleDelete = async (ev: ParishEventRecord) => {
        if (!confirm(`Delete event "${ev.title}"?`)) return;
        await apiDeleteParishEvent(ev.id);
        await loadData();
    };

    // Calendar helpers
    const year = currentMonth.getFullYear();
    const monthIdx = currentMonth.getMonth();
    const firstDay = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const calendarCells: Array<number | null> = [];
    for (let i = 0; i < firstDay; i++) calendarCells.push(null);
    for (let d = 1; d <= daysInMonth; d++) calendarCells.push(d);

    const monthLabel = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const formatDateKey = (day: number) => `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedEvents = events.slice((safePage - 1) * pageSize, safePage * pageSize);

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 font-serif tracking-tight">
                        Events &amp; Calendar
                    </h2>
                    <p className="text-xs text-slate-500">
                        {events.length} parish events &bull; {masses.length} scheduled Masses
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
                        <button
                            type="button"
                            onClick={() => setViewMode('calendar')}
                            className={`px-3 py-1.5 rounded-lg cursor-pointer ${viewMode === 'calendar' ? 'bg-[#15284b] text-white' : 'text-slate-600'}`}
                        >
                            Calendar
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            className={`px-3 py-1.5 rounded-lg cursor-pointer ${viewMode === 'list' ? 'bg-[#15284b] text-white' : 'text-slate-600'}`}
                        >
                            Events List ({events.length})
                        </button>
                    </div>
                    {canManage && (
                        <button
                            type="button"
                            onClick={() => setShowModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                        >
                            <Plus className="size-4" />
                            <span>Create Event</span>
                        </button>
                    )}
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

            {/* Calendar Interface */}
            {viewMode === 'calendar' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(new Date(year, monthIdx - 1, 1))}
                            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                            <ChevronLeft className="size-4" />
                        </button>
                        <h3 className="font-black text-base text-slate-900 font-serif">{monthLabel}</h3>
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(new Date(year, monthIdx + 1, 1))}
                            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                            <ChevronRight className="size-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-400">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                            <div key={d} className="py-1">{d}</div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                        {calendarCells.map((day, i) => {
                            if (!day) return <div key={`empty-${i}`} className="min-h-20 rounded-xl bg-slate-50/50" />;
                            const key = formatDateKey(day);
                            const dayEvents = events.filter((e) => e.event_date === key);
                            const dayMasses = masses.filter((m) => m.date === key);

                            return (
                                <div key={key} className="min-h-22 rounded-xl border border-slate-100 p-1.5 bg-white hover:border-slate-300 transition space-y-1">
                                    <div className="text-[11px] font-bold text-slate-700">{day}</div>
                                    {dayMasses.map((m) => (
                                        <div key={m.id} className="rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[9px] font-bold truncate" title={`${m.title} (${m.time})`}>
                                            ✝ {m.title}
                                        </div>
                                    ))}
                                    {dayEvents.map((ev) => (
                                        <div key={ev.id} className="rounded bg-indigo-100 text-indigo-900 px-1.5 py-0.5 text-[9px] font-bold truncate" title={`${ev.title} (${ev.start_time})`}>
                                            ★ {ev.title}
                                        </div>
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Events List */}
            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">Loading events...</div>
            ) : events.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                    <Calendar className="size-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No parish events scheduled yet</p>
                </div>
            ) : (
                <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {paginatedEvents.map((ev) => (
                        <div key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold">
                                            {ev.category}
                                        </span>
                                        <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                                            {ev.status}
                                        </span>
                                    </div>
                                    <h3 className="font-black text-base text-slate-900 font-serif mt-1">{ev.title}</h3>
                                </div>
                                {canManage && (
                                    <button onClick={() => handleDelete(ev)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer">
                                        <Trash2 className="size-4" />
                                    </button>
                                )}
                            </div>

                            {ev.description && <p className="text-xs text-slate-600 leading-relaxed">{ev.description}</p>}

                            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                                <div className="flex items-center gap-1.5"><Calendar className="size-3.5 text-amber-600" /> {ev.event_date}</div>
                                <div className="flex items-center gap-1.5"><Clock className="size-3.5 text-indigo-600" /> {ev.start_time}{ev.end_time ? ` - ${ev.end_time}` : ''}</div>
                                <div className="flex items-center gap-1.5 col-span-2"><MapPin className="size-3.5 text-emerald-600" /> {ev.location}</div>
                            </div>

                            {ev.participating_ministries?.length > 0 && (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {ev.participating_ministries.map((m) => (
                                        <span key={m} className="rounded-md bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 text-[10px] font-bold">
                                            {m}
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
                                    <Users className="size-3.5 text-indigo-600" />
                                    {ev.participants_count} registered{ev.max_participants ? ` / ${ev.max_participants}` : ''}
                                </span>
                                {ev.allow_registration && ev.status === 'upcoming' && (
                                    <button
                                        type="button"
                                        onClick={() => handleToggleRegistration(ev)}
                                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                                            ev.is_registered
                                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-rose-50 hover:text-rose-700'
                                                : 'bg-[#15284b] text-white hover:bg-[#1d396a]'
                                        }`}
                                    >
                                        {ev.is_registered ? '✓ Registered (Click to Cancel)' : 'Register to Attend'}
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
                <PaginationBar
                    currentPage={safePage}
                    totalItems={events.length}
                    pageSize={pageSize}
                    onPageChange={setCurrentPage}
                />
                </div>
            )}

            {/* Create Event Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh] overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-[#15284b] text-amber-300 flex items-center justify-center">
                                    <Calendar className="size-4.5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 tracking-tight">Create Parish Event</h3>
                                    <p className="text-xs text-slate-500">Add an event to the parish calendar</p>
                                </div>
                            </div>
                            <button onClick={() => setShowModal(false)} className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><X className="size-4.5" /></button>
                        </div>
                        <form onSubmit={handleCreateEvent} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                                <div>
                                    <label className="parish-label">Event Title <span className="text-rose-500">*</span></label>
                                    <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Parish Lenten Recollection" className="parish-input" />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="parish-label">Category <span className="text-rose-500">*</span></label>
                                        <select value={category} onChange={(e) => setCategory(e.target.value)} className="parish-select">
                                            {(categories.length > 0 ? categories : ['Parish Fiesta', 'Recollection', 'Youth Gathering', 'Community Outreach', 'Holy Week Celebration']).map((c) => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="parish-label">Date <span className="text-rose-500">*</span></label>
                                        <input type="date" required min={todayIsoDate()} value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="parish-input" />
                                    </div>
                                    <div>
                                        <label className="parish-label">Start Time <span className="text-rose-500">*</span></label>
                                        <input required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="parish-input" />
                                    </div>
                                    <div>
                                        <label className="parish-label">End Time</label>
                                        <input value={endTime} onChange={(e) => setEndTime(e.target.value)} className="parish-input" />
                                    </div>
                                    <div>
                                        <label className="parish-label">Location</label>
                                        <input value={location} onChange={(e) => setLocation(e.target.value)} className="parish-input" />
                                    </div>
                                    <div>
                                        <label className="parish-label">Organizer</label>
                                        <input value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} placeholder="Youth Ministry" className="parish-input" />
                                    </div>
                                </div>
                                <div>
                                    <label className="parish-label">Participating Ministries</label>
                                    <div className="flex flex-wrap gap-2">
                                        {['Altar Server', 'Lourdes', 'Choir', 'Lector & Commentator', 'SocCom', 'LML', 'Usher'].map((m) => (
                                            <label key={m} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer hover:border-slate-300">
                                                <input
                                                    type="checkbox"
                                                    checked={ministriesInput.includes(m)}
                                                    onChange={(e) =>
                                                        setMinistriesInput((prev) => (e.target.checked ? [...prev, m] : prev.filter((x) => x !== m)))
                                                    }
                                                />
                                                <span>{m}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className="parish-label">Description</label>
                                    <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional event details..." className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:outline-none focus:ring-4 focus:ring-[#15284b]/10" />
                                </div>
                                <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={allowReg} onChange={(e) => setAllowReg(e.target.checked)} className="size-4 rounded" />
                                        <span className="font-medium text-slate-700">Allow Parishioner RSVP</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="size-4 rounded" />
                                        <span className="font-medium text-slate-700">Show on Public Page</span>
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={5000}
                                        placeholder="Max cap"
                                        value={maxParticipants}
                                        onChange={(e) => setMaxParticipants(e.target.value)}
                                        className="h-9 w-28 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                                    />
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
                                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] text-xs font-semibold text-white cursor-pointer shadow-xs">
                                    {saving ? 'Saving...' : 'Schedule Event'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
