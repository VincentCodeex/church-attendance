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
    CalendarCheck2,
} from 'lucide-react';
import { ParishEventRecord } from '@/types/parish';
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
    const [calendarAppointments, setCalendarAppointments] = useState<any[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [ministries, setMinistries] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
    const [currentMonth, setCurrentMonth] = useState(() => new Date());
    const [selectedDayKey, setSelectedDayKey] = useState<string>(() => new Date().toISOString().split('T')[0]);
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
    const [audienceType, setAudienceType] = useState<'all' | 'parishioners' | 'staff' | 'servants' | 'ministry'>('all');
    const [targetAudience, setTargetAudience] = useState('');
    const [ministriesInput, setMinistriesInput] = useState<string[]>([]);
    const [allowReg, setAllowReg] = useState(true);
    const [maxParticipants, setMaxParticipants] = useState('');
    const [isPublic, setIsPublic] = useState(true);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await apiGetParishEvents();
            setEvents(res.events || []);
            setMasses(res.masses || []);
            setCalendarAppointments(res.appointments || []);
            setCategories(res.categories || []);
            setMinistries(res.ministries || []);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to load parish calendar.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const submitEvent = async (forceOverride = false) => {
        setSaving(true);
        setFeedback(null);
        try {
            const fd = new FormData();
            fd.append('title', title.trim());
            fd.append('category', category);
            if (description.trim()) fd.append('description', description.trim());
            fd.append('event_date', eventDate);
            fd.append('start_time', startTime.trim());
            if (endTime.trim()) fd.append('end_time', endTime.trim());
            fd.append('location', location.trim());
            if (organizerName.trim()) fd.append('organizer_name', organizerName.trim());
            fd.append('audience_type', audienceType);
            if (audienceType === 'ministry' && targetAudience.trim()) {
                fd.append('target_audience', targetAudience.trim());
            }
            fd.append('participating_ministries', JSON.stringify(ministriesInput));
            fd.append('allow_registration', allowReg ? '1' : '0');
            if (maxParticipants) fd.append('max_participants', maxParticipants);
            fd.append('is_public', audienceType === 'all' && isPublic ? '1' : '0');
            if (forceOverride) fd.append('force_override', '1');
            if (imageFile) fd.append('image', imageFile);

            const res = await apiCreateParishEvent(fd);
            if (res?.conflict) {
                const proceed = confirm(`Schedule Conflict Detected:\n${res.message}\n\nSchedule this event anyway?`);
                if (proceed) {
                    await submitEvent(true);
                }
                return;
            }

            setFeedback({ type: 'success', text: res.message });
            setShowModal(false);
            setTitle('');
            setDescription('');
            setImageFile(null);
            setImagePreview(null);
            await loadData();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to create event.' });
        } finally {
            setSaving(false);
        }
    };

    const handleCreateEvent = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitEvent(false);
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

    const selectedDayMasses = masses.filter((m) => m.date === selectedDayKey);
    const selectedDayEvents = events.filter((e) => e.event_date === selectedDayKey);
    const selectedDayAppts = calendarAppointments.filter((a) => a.date === selectedDayKey);

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-xl font-extrabold text-slate-900 font-serif tracking-tight">
                    Parish Calendar &amp; Events
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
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
                            Events ({events.length})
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
                    <button onClick={() => setFeedback(null)} className="cursor-pointer"><X className="size-4" /></button>
                </div>
            )}

            {/* Unified Responsive Calendar (Masses + Events + Appointments) */}
            {viewMode === 'calendar' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(new Date(year, monthIdx - 1, 1))}
                            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                            aria-label="Previous month"
                        >
                            <ChevronLeft className="size-4" />
                        </button>
                        <h3 className="font-black text-sm sm:text-base text-slate-900 font-serif">{monthLabel}</h3>
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(new Date(year, monthIdx + 1, 1))}
                            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                            aria-label="Next month"
                        >
                            <ChevronRight className="size-4" />
                        </button>
                    </div>

                    {/* Legend */}
                    <div className="flex items-center gap-3 flex-wrap text-[11px] font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-400" /> Masses</span>
                        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-indigo-500" /> Events</span>
                        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-emerald-500" /> Appointments</span>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-400">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                            <div key={d} className="py-1">{d}</div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                        {calendarCells.map((day, i) => {
                            if (!day) return <div key={`empty-${i}`} className="min-h-12 sm:min-h-22 rounded-xl bg-slate-50/50" />;
                            const key = formatDateKey(day);
                            const dayEvents = events.filter((e) => e.event_date === key);
                            const dayMasses = masses.filter((m) => m.date === key);
                            const dayAppts = calendarAppointments.filter((a) => a.date === key);
                            const isSelected = selectedDayKey === key;

                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setSelectedDayKey(key)}
                                    className={`min-h-12 sm:min-h-22 rounded-xl border p-1 sm:p-1.5 text-left transition space-y-1 cursor-pointer ${
                                        isSelected
                                            ? 'border-[#15284b] bg-indigo-50/40 ring-1 ring-[#15284b]'
                                            : 'border-slate-100 bg-white hover:border-slate-300'
                                    }`}
                                >
                                    <div className="text-[11px] font-bold text-slate-700">{day}</div>
                                    {/* Mobile compact dots */}
                                    <div className="flex sm:hidden items-center gap-1 flex-wrap">
                                        {dayMasses.length > 0 && <span className="size-2 rounded-full bg-amber-400" />}
                                        {dayEvents.length > 0 && <span className="size-2 rounded-full bg-indigo-500" />}
                                        {dayAppts.length > 0 && <span className="size-2 rounded-full bg-emerald-500" />}
                                    </div>
                                    {/* Tablet/Desktop item pills */}
                                    <div className="hidden sm:block space-y-0.5">
                                        {dayMasses.slice(0, 2).map((m) => (
                                            <div key={m.id} className="rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[9px] font-bold truncate" title={`${m.title} (${m.time})`}>
                                                ✝ {m.title}
                                            </div>
                                        ))}
                                        {dayEvents.slice(0, 2).map((ev) => (
                                            <div key={ev.id} className="rounded bg-indigo-100 text-indigo-900 px-1.5 py-0.5 text-[9px] font-bold truncate" title={`${ev.title} (${ev.start_time})`}>
                                                ★ {ev.title}
                                            </div>
                                        ))}
                                        {dayAppts.slice(0, 2).map((ap) => (
                                            <div key={ap.id} className="rounded bg-emerald-100 text-emerald-900 px-1.5 py-0.5 text-[9px] font-bold truncate" title={`${ap.title} (${ap.time})`}>
                                                • {ap.title}
                                            </div>
                                        ))}
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Selected Day Agenda (Especially helpful on Mobile phones) */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                        <div className="font-bold text-slate-800 flex items-center justify-between">
                            <span>Schedule for {selectedDayKey}</span>
                            <span className="text-[11px] text-slate-500">
                                {selectedDayMasses.length + selectedDayEvents.length + selectedDayAppts.length} item(s)
                            </span>
                        </div>
                        {selectedDayMasses.length + selectedDayEvents.length + selectedDayAppts.length === 0 ? (
                            <p className="text-slate-400 text-[11px]">No Masses, events, or appointments scheduled on this date.</p>
                        ) : (
                            <div className="space-y-1.5">
                                {selectedDayMasses.map((m) => (
                                    <div key={`m-${m.id}`} className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between gap-2">
                                        <span className="font-bold text-amber-950">✝ {m.title}</span>
                                        <span className="font-mono text-[11px] text-amber-800 shrink-0">{m.time}</span>
                                    </div>
                                ))}
                                {selectedDayEvents.map((ev) => (
                                    <div key={`e-${ev.id}`} className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 flex items-center justify-between gap-2">
                                        <span className="font-bold text-indigo-950">★ {ev.title} ({ev.location})</span>
                                        <span className="font-mono text-[11px] text-indigo-800 shrink-0">{ev.start_time}</span>
                                    </div>
                                ))}
                                {selectedDayAppts.map((ap) => (
                                    <div key={`a-${ap.id}`} className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2">
                                        <span className="font-bold text-emerald-950 inline-flex items-center gap-1.5">
                                            <CalendarCheck2 className="size-3.5 text-emerald-700 shrink-0" />
                                            {ap.title} — {ap.requester_name}
                                            {ap.assigned_personnel_name ? ` (${ap.assigned_personnel_name})` : ''}
                                        </span>
                                        <span className="font-mono text-[11px] text-emerald-800 shrink-0">{ap.time}</span>
                                    </div>
                                ))}
                            </div>
                        )}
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
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {events.map((ev) => (
                        <div key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
                            {ev.image_url && (
                                <img src={ev.image_url} alt={ev.title} className="w-full h-40 rounded-xl object-cover border border-slate-200" />
                            )}
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold">
                                            {ev.category}
                                        </span>
                                        <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                                            {ev.status}
                                        </span>
                                        {ev.audience_type && ev.audience_type !== 'all' && (
                                            <span className="rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-bold">
                                                {ev.target_audience || ev.audience_type}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="font-black text-base text-slate-900 font-serif mt-1">{ev.title}</h3>
                                </div>
                                {canManage && (
                                    <button onClick={() => handleDelete(ev)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0">
                                        <Trash2 className="size-4" />
                                    </button>
                                )}
                            </div>

                            {ev.description && <p className="text-xs text-slate-600 leading-relaxed">{ev.description}</p>}

                            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                                <div className="flex items-center gap-1.5"><Calendar className="size-3.5 text-amber-600 shrink-0" /> {ev.event_date}</div>
                                <div className="flex items-center gap-1.5"><Clock className="size-3.5 text-indigo-600 shrink-0" /> {ev.start_time}{ev.end_time ? ` - ${ev.end_time}` : ''}</div>
                                <div className="flex items-center gap-1.5 col-span-2"><MapPin className="size-3.5 text-emerald-600 shrink-0" /> {ev.location}</div>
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

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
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
                                        {ev.is_registered ? 'Registered (Cancel)' : 'Register'}
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create Event Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Create Parish Event</h3>
                            <button onClick={() => setShowModal(false)} className="cursor-pointer p-1"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleCreateEvent} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Event Title *</label>
                                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Ministry Recollection" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Category *</label>
                                    <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                        {(categories.length > 0 ? categories : ['Parish Fiesta', 'Ministry Activity', 'Recollection', 'Youth Gathering', 'Parish Meeting']).map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Event Date *</label>
                                    <input type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Start Time *</label>
                                    <input required value={startTime} onChange={(e) => setStartTime(e.target.value)} placeholder="09:00 AM" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">End Time</label>
                                    <input value={endTime} onChange={(e) => setEndTime(e.target.value)} placeholder="12:00 PM" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Location</label>
                                    <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Organizer</label>
                                    <input value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} placeholder="Parish Office" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Target Audience</label>
                                    <select value={audienceType} onChange={(e) => setAudienceType(e.target.value as any)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                        <option value="all">Everyone</option>
                                        <option value="parishioners">All Parishioners</option>
                                        <option value="servants">All Servants</option>
                                        <option value="staff">All Staff</option>
                                        <option value="ministry">Specific Ministry</option>
                                    </select>
                                </div>
                                {audienceType === 'ministry' && (
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Select Ministry *</label>
                                        <select required value={targetAudience} onChange={(e) => setTargetAudience(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                            <option value="">Choose ministry...</option>
                                            {(ministries.length > 0 ? ministries : ['Altar Server', 'Choir', 'Lector & Commentator', 'LML', 'Lourdes', 'SocCom', 'Usher']).map((m) => (
                                                <option key={m} value={m}>{m}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Description</label>
                                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Event agenda and details..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Cover Image (Optional, Max 5MB)</label>
                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0] || null;
                                        setImageFile(f);
                                        setImagePreview(f ? URL.createObjectURL(f) : null);
                                    }}
                                    className="w-full text-[11px]"
                                />
                                {imagePreview && <img src={imagePreview} alt="Event preview" className="mt-2 h-20 rounded-xl object-cover border border-slate-200" />}
                            </div>
                            <div className="flex flex-wrap items-center gap-4 pt-1">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={allowReg} onChange={(e) => setAllowReg(e.target.checked)} />
                                    <span className="font-semibold text-slate-700">Allow Registration</span>
                                </label>
                                {audienceType === 'all' && (
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
                                        <span className="font-semibold text-slate-700">Publicly Visible</span>
                                    </label>
                                )}
                            </div>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#15284b] text-white font-bold hover:bg-[#1d396a] disabled:opacity-50 cursor-pointer">
                                    {saving ? 'Scheduling...' : 'Save Event'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
