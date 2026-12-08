import React, { useState } from 'react';
import { Head } from '@inertiajs/react';
import {
    Megaphone,
    Calendar,
    Clock,
    AlertTriangle,
    FileText,
    MapPin,
    ShieldCheck,
    LogIn,
    Phone,
    Mail,
} from 'lucide-react';
import { ParishCrest } from '@/components/parish/parish-crest';
import { AnnouncementRecord } from '@/types/parish';

interface PublicAnnouncementsPageProps {
    parishName: string;
    diocese: string;
    liturgicalSeason: string;
    contactEmail: string;
    contactPhone: string;
    announcements: AnnouncementRecord[];
    upcomingMasses: Array<{
        id: string;
        name: string;
        season: string;
        date: string;
        time: string;
        presider: string;
        language: string;
        typeBadge: string;
    }>;
    upcomingEvents: Array<{
        id: number;
        title: string;
        category: string;
        description: string;
        event_date: string;
        start_time: string;
        end_time?: string | null;
        location: string;
        organizer_name: string;
    }>;
    categories: string[];
}

export default function PublicAnnouncementsPage({
    parishName,
    diocese,
    liturgicalSeason,
    contactEmail,
    contactPhone,
    announcements,
    upcomingMasses,
    upcomingEvents,
    categories,
}: PublicAnnouncementsPageProps) {
    const [selectedCategory, setSelectedCategory] = useState('All');

    const filtered = announcements.filter((a) => (selectedCategory === 'All' ? true : a.category === selectedCategory));

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <Head title={`Public Parish Bulletin - ${parishName}`} />

            {/* Top Sanctuary Header */}
            <header className="bg-gradient-to-r from-[#0b1329] via-[#15284b] to-[#0f1c38] text-white border-b-4 border-amber-500">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <ParishCrest className="size-12 shrink-0" />
                        <div>
                            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-400">
                                {diocese} &bull; {liturgicalSeason}
                            </div>
                            <h1 className="text-xl sm:text-2xl font-black font-serif tracking-tight">{parishName}</h1>
                            <p className="text-xs text-slate-300">Public Parish Information Center &amp; Mass Schedules</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <a
                            href="/parish/verify-code"
                            className="rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white transition"
                        >
                            Verify Email Code
                        </a>
                        <a
                            href="/login"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md transition"
                        >
                            <LogIn className="size-4" />
                            <span>Parishioner / Staff Login</span>
                        </a>
                    </div>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left 8 cols: Public Announcements */}
                <section className="lg:col-span-8 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Megaphone className="size-5 text-amber-600" />
                            <h2 className="text-lg font-black font-serif text-slate-900">Public Parish Announcements</h2>
                        </div>
                        <select
                            value={selectedCategory}
                            onChange={(e) => setSelectedCategory(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
                        >
                            <option value="All">All Categories</option>
                            {categories.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>

                    {filtered.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                            No public announcements in this category right now.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {filtered.map((a) => (
                                <article
                                    key={a.id}
                                    className={`rounded-2xl border p-5 shadow-xs space-y-3 ${
                                        a.is_urgent ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 flex-wrap">
                                        {a.is_urgent && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                                                <AlertTriangle className="size-3" /> Urgent Notice
                                            </span>
                                        )}
                                        <span className="rounded-full bg-amber-50 text-amber-900 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold">
                                            {a.category}
                                        </span>
                                        <span className="text-[11px] text-slate-400">{a.published_at || a.created_at}</span>
                                    </div>
                                    <h3 className="text-lg font-black text-slate-900 font-serif">{a.title}</h3>
                                    {a.image_url && (
                                        <img src={a.image_url} alt={a.title} className="rounded-xl max-h-72 object-cover border border-slate-200" />
                                    )}
                                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{a.content}</p>
                                    {a.attachment_url && (
                                        <a
                                            href={a.attachment_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                                        >
                                            <FileText className="size-4" />
                                            <span>{a.attachment_name || 'View Parish PDF Document'}</span>
                                        </a>
                                    )}
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                {/* Right 4 cols: Upcoming Mass Schedules + Public Events + Privacy Notice */}
                <aside className="lg:col-span-4 space-y-5">
                    {/* Mass Schedules */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                            <Calendar className="size-4 text-[#15284b]" />
                            <h3 className="font-bold text-sm uppercase tracking-wide text-slate-900 font-serif">
                                Upcoming Holy Masses
                            </h3>
                        </div>
                        {upcomingMasses.length === 0 ? (
                            <p className="text-xs text-slate-500">No upcoming Mass schedules posted yet.</p>
                        ) : (
                            <div className="space-y-2.5">
                                {upcomingMasses.map((m) => (
                                    <div key={m.id} className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs space-y-1">
                                        <div className="font-bold text-slate-900">{m.name}</div>
                                        <div className="flex items-center gap-2 text-[11px] text-slate-600">
                                            <Clock className="size-3 text-amber-600" />
                                            <span>{m.date} &bull; {m.time}</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500">Presider: {m.presider} ({m.language})</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Upcoming Parish Events */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                            <Calendar className="size-4 text-emerald-600" />
                            <h3 className="font-bold text-sm uppercase tracking-wide text-slate-900 font-serif">
                                Upcoming Parish Events
                            </h3>
                        </div>
                        {upcomingEvents.length === 0 ? (
                            <p className="text-xs text-slate-500">No upcoming public parish events posted.</p>
                        ) : (
                            <div className="space-y-2.5">
                                {upcomingEvents.map((e) => (
                                    <div key={e.id} className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-3 text-xs space-y-1">
                                        <span className="text-[10px] font-bold uppercase text-emerald-700">{e.category}</span>
                                        <div className="font-bold text-slate-900">{e.title}</div>
                                        <div className="text-[11px] text-slate-600">{e.event_date} &bull; {e.start_time}</div>
                                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                            <MapPin className="size-3" /> {e.location}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Parish Contact & RA 10173 Privacy Notice */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs text-slate-600">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <ShieldCheck className="size-4 text-emerald-600" />
                            <span>Data Privacy Notice (RA 10173)</span>
                        </div>
                        <p className="text-[11px] leading-relaxed">
                            In compliance with the Philippine Data Privacy Act of 2012 (RA 10173), this public portal displays only officially published parish announcements and liturgical schedules. Personal parishioner records and private documents are strictly restricted to authenticated, authorized users.
                        </p>
                        <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                            <div className="flex items-center gap-1.5"><Phone className="size-3 text-slate-400" /> {contactPhone}</div>
                            <div className="flex items-center gap-1.5"><Mail className="size-3 text-slate-400" /> {contactEmail}</div>
                        </div>
                    </div>
                </aside>
            </main>
        </div>
    );
}
