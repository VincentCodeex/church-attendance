import React, { useEffect, useState } from 'react';
import {
    BarChart3,
    Download,
    Printer,
    Users,
    Home,
    Calendar,
    Activity,
    RefreshCw,
} from 'lucide-react';
import { ParishAnalyticsData } from '@/types/parish';
import { apiGetParishAnalytics } from '@/lib/parish-api';

export const ParishAnalytics: React.FC = () => {
    const [data, setData] = useState<ParishAnalyticsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadAnalytics = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiGetParishAnalytics();
            setData(res);
        } catch (err: any) {
            setError(err.message || 'Unable to load parish analytics.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAnalytics();
    }, []);

    const BarRow = ({ label, count, max, color }: { label: string; count: number; max: number; color: string }) => {
        const pct = max > 0 ? Math.round((count / max) * 100) : 0;
        return (
            <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 truncate pr-2">{label}</span>
                    <span className="font-mono font-bold text-slate-900">{count}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }} />
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
                Compiling real-time parish analytics...
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-800">
                {error || 'Analytics data unavailable.'}
            </div>
        );
    }

    const maxBarangay = Math.max(...data.parishioners.by_barangay.map((x) => x.count), 1);
    const maxAge = Math.max(...data.parishioners.by_age_group.map((x) => x.count), 1);
    const maxMinistry = Math.max(...data.parishioners.by_ministry.map((x) => x.count), 1);
    const maxTrend = Math.max(...data.parishioners.monthly_trends.map((x) => x.count), 1);

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                <div>
                    <h2 className="text-xl font-extrabold text-slate-900 font-serif tracking-tight">
                        Parish Reports &amp; Community Analytics
                    </h2>
                    <p className="text-xs text-slate-500">
                        Live demographics, household statistics, appointment KPIs &amp; ministry participation &bull; Updated {data.generated_at}
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={loadAnalytics}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                        <RefreshCw className="size-3.5" /> Refresh
                    </button>
                    <a
                        href="/api/parish/analytics/export"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs"
                    >
                        <Download className="size-3.5" /> Export Excel (CSV)
                    </a>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-3.5 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                    >
                        <Printer className="size-3.5" /> Print / Save PDF
                    </button>
                </div>
            </div>

            {/* Top Executive KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-bold uppercase text-[10px]">Total Parishioners</span>
                        <Users className="size-4 text-indigo-600" />
                    </div>
                    <div className="text-3xl font-black text-slate-900">{data.parishioners.total}</div>
                    <div className="text-[11px] text-slate-500">
                        {data.parishioners.active} active &bull; {data.parishioners.inactive} inactive &bull; {data.parishioners.verified_emails} verified emails
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-bold uppercase text-[10px]">Households</span>
                        <Home className="size-4 text-amber-600" />
                    </div>
                    <div className="text-3xl font-black text-slate-900">{data.households.total_households}</div>
                    <div className="text-[11px] text-slate-500">
                        {data.households.parishioners_in_households} members linked &bull; avg {data.households.avg_household_size}/family
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-bold uppercase text-[10px]">Appointments</span>
                        <Calendar className="size-4 text-emerald-600" />
                    </div>
                    <div className="text-3xl font-black text-slate-900">{data.appointments.total}</div>
                    <div className="text-[11px] text-slate-500">
                        {data.appointments.pending} pending &bull; {data.appointments.approved} approved &bull; {data.appointments.completed} completed
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-bold uppercase text-[10px]">Parish Activities</span>
                        <Activity className="size-4 text-rose-600" />
                    </div>
                    <div className="text-3xl font-black text-slate-900">{data.activities.total_events}</div>
                    <div className="text-[11px] text-slate-500">
                        {data.activities.upcoming_events} upcoming &bull; {data.activities.total_event_participants} RSVPs &bull; {data.activities.attendance.total_records} check-ins
                    </div>
                </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Parishioners by Barangay */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                    <h3 className="font-bold text-sm text-slate-900 font-serif uppercase tracking-wide flex items-center gap-2">
                        <BarChart3 className="size-4 text-indigo-600" /> Parishioners per Barangay / GKK
                    </h3>
                    <div className="space-y-3">
                        {data.parishioners.by_barangay.slice(0, 8).map((row) => (
                            <BarRow key={row.label} label={row.label} count={row.count} max={maxBarangay} color="bg-indigo-600" />
                        ))}
                    </div>
                </div>

                {/* Age Group & Gender Distribution */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
                    <div className="space-y-3">
                        <h3 className="font-bold text-sm text-slate-900 font-serif uppercase tracking-wide">Age Group Distribution</h3>
                        {data.parishioners.by_age_group.map((row) => (
                            <BarRow key={row.label} label={row.label} count={row.count} max={maxAge} color="bg-amber-500" />
                        ))}
                    </div>
                    <div className="pt-3 border-t border-slate-100">
                        <h4 className="font-bold text-xs text-slate-700 uppercase tracking-wider mb-2">Gender Breakdown</h4>
                        <div className="flex flex-wrap gap-2">
                            {data.parishioners.by_gender.map((g) => (
                                <div key={g.label} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                                    <span className="text-slate-500 font-semibold">{g.label}: </span>
                                    <span className="font-black text-slate-900">{g.count}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Ministry Membership Statistics */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                    <h3 className="font-bold text-sm text-slate-900 font-serif uppercase tracking-wide">Ministry Membership Statistics</h3>
                    <div className="space-y-3">
                        {data.parishioners.by_ministry.map((row) => (
                            <BarRow
                                key={row.label}
                                label={row.label}
                                count={row.count}
                                max={maxMinistry}
                                color={row.label.includes('No Ministry') ? 'bg-slate-400' : 'bg-emerald-600'}
                            />
                        ))}
                    </div>
                </div>

                {/* Monthly Registration Trends & Appointment Categories */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
                    <div>
                        <h3 className="font-bold text-sm text-slate-900 font-serif uppercase tracking-wide mb-4">
                            Monthly Registration Trends (Last 6 Months)
                        </h3>
                        <div className="grid grid-cols-6 gap-2 items-end h-36 pt-4">
                            {data.parishioners.monthly_trends.map((m) => {
                                const hPct = maxTrend > 0 ? Math.round((m.count / maxTrend) * 100) : 0;
                                return (
                                    <div key={m.month} className="flex flex-col items-center gap-1 h-full justify-end">
                                        <span className="text-[10px] font-mono font-bold text-slate-700">{m.count}</span>
                                        <div className="w-full max-w-10 rounded-t-lg bg-[#15284b]" style={{ height: `${Math.max(hPct, m.count > 0 ? 12 : 4)}%` }} />
                                        <span className="text-[9px] font-semibold text-slate-500 truncate">{m.month.split(' ')[0]}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                        <h4 className="font-bold text-xs text-slate-700 uppercase tracking-wider mb-2">Most Requested Appointment Categories</h4>
                        {data.appointments.by_category.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">No appointments requested yet.</p>
                        ) : (
                            <div className="space-y-2">
                                {data.appointments.by_category.map((c) => (
                                    <div key={c.label} className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-3 py-1.5">
                                        <span className="font-semibold text-slate-800">{c.label}</span>
                                        <span className="font-mono font-bold text-indigo-700">{c.count}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
