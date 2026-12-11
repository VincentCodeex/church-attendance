import React, { useState, useMemo } from 'react';
import {
    Activity,
    Search,
    Shield,
    Calendar,
    Clock,
    User,
    Layers,
    Filter,
    ChevronRight,
    RefreshCw,
    CheckCircle2,
    AlertTriangle,
} from 'lucide-react';
import { ParishActivityLog } from '@/types/parish';

interface ActivityLogsProps {
    logs: ParishActivityLog[];
    onRefresh?: () => void;
    season?: string;
}

export const ActivityLogs: React.FC<ActivityLogsProps> = ({ logs, onRefresh }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedModule, setSelectedModule] = useState('All');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 12;

    const modules = useMemo(() => {
        const set = new Set<string>();
        logs.forEach((l) => {
            if (l.module) set.add(l.module);
        });
        return ['All', ...Array.from(set)];
    }, [logs]);

    const filtered = useMemo(() => {
        return logs.filter((l) => {
            const matchesSearch =
                l.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                l.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
                l.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (l.module && l.module.toLowerCase().includes(searchQuery.toLowerCase()));

            const matchesModule = selectedModule === 'All' || l.module === selectedModule;

            return matchesSearch && matchesModule;
        });
    }, [logs, searchQuery, selectedModule]);

    const totalPages = Math.ceil(filtered.length / pageSize) || 1;
    const paginated = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filtered.slice(start, start + pageSize);
    }, [filtered, currentPage]);

    return (
        <div className="space-y-6">
            {/* Header & Breadcrumbs */}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <span>Dashboard</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span>Security &amp; Audit</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span className="text-amber-600 font-bold">Activity Logs</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                    <div>
                        <span className="text-[10px] font-extrabold tracking-widest uppercase text-indigo-600 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                            AUDIT &amp; SECURITY TRAIL
                        </span>
                        <h2 className="text-2xl font-bold text-slate-900 font-serif mt-1">
                            System Activity Logs
                        </h2>
                        <p className="text-xs text-slate-600">
                            Real-time immutable audit records of all logins, member updates, attendance check-ins, and permission changes.
                        </p>
                    </div>

                    {onRefresh && (
                        <button
                            type="button"
                            onClick={onRefresh}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all cursor-pointer shadow-xs"
                        >
                            <RefreshCw className="size-3.5 text-slate-500" />
                            <span>Refresh Logs</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
                        <span>TOTAL LOGGED EVENTS</span>
                        <div className="size-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            <Activity className="size-4" />
                        </div>
                    </div>
                    <div className="mt-2 text-3xl font-extrabold text-slate-900 font-mono">
                        {logs.length}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
                        <span>ACTIVE MODULES AUDITED</span>
                        <div className="size-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Layers className="size-4" />
                        </div>
                    </div>
                    <div className="mt-2 text-3xl font-extrabold text-slate-900 font-mono">
                        {modules.length - 1}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
                        <span>AUDIT STATUS</span>
                        <div className="size-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Shield className="size-4" />
                        </div>
                    </div>
                    <div className="mt-2 text-lg font-bold text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="size-5" />
                        <span>Active &amp; Recording</span>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
                    <div className="relative w-full sm:w-72">
                        <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search by user, action, description..."
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>

                    <select
                        value={selectedModule}
                        onChange={(e) => {
                            setSelectedModule(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
                    >
                        {modules.map((m) => (
                            <option key={m} value={m}>
                                Module: {m}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="text-xs text-slate-500 font-medium">
                    Showing <strong className="text-slate-900">{filtered.length}</strong> activity records
                </div>
            </div>

            {/* Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="py-3.5 px-5">TIMESTAMP</th>
                                <th className="py-3.5 px-5">USER</th>
                                <th className="py-3.5 px-5">ACTION</th>
                                <th className="py-3.5 px-5">MODULE</th>
                                <th className="py-3.5 px-5">DESCRIPTION</th>
                                <th className="py-3.5 px-5 text-right">IP</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                            {paginated.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-slate-400">
                                        No activity logs matched your filter.
                                    </td>
                                </tr>
                            ) : (
                                paginated.map((log) => (
                                    <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                                        <td className="py-3.5 px-5 text-slate-600 whitespace-nowrap font-mono text-[11px]">
                                            <div className="flex items-center gap-1.5">
                                                <Clock className="size-3 text-slate-400" />
                                                <span>{log.timestamp}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5 font-bold text-slate-900 whitespace-nowrap">
                                            <div className="flex items-center gap-2">
                                                <div className="size-6 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] font-bold">
                                                    {log.userName[0]}
                                                </div>
                                                <span>{log.userName}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5 whitespace-nowrap">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-5 text-slate-700 whitespace-nowrap">
                                            <span className="font-medium bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                                                {log.module}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-5 text-slate-700 max-w-md">
                                            <p className="line-clamp-2">{log.description}</p>
                                        </td>
                                        <td className="py-3.5 px-5 text-right text-slate-400 font-mono text-[11px] whitespace-nowrap">
                                            {log.ipAddress || '127.0.0.1'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between p-4 border-t border-slate-200 text-xs text-slate-500">
                    <div>
                        Showing {(currentPage - 1) * pageSize + 1} -{' '}
                        {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage(1)}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &laquo;
                        </button>
                        <button
                            type="button"
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &lsaquo;
                        </button>
                        <span className="px-3 py-1 font-bold text-slate-900">
                            Page {currentPage} of {totalPages}
                        </span>
                        <button
                            type="button"
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &rsaquo;
                        </button>
                        <button
                            type="button"
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage(totalPages)}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &raquo;
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
