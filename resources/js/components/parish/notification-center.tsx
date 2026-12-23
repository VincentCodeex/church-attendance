import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, CheckCircle2, Clock, Filter, RefreshCw } from 'lucide-react';
import { ParishNotification } from '@/types/parish';

interface NotificationCenterProps {
    notifications: ParishNotification[];
    onMarkRead: (id: string) => void;
    onMarkAllRead: () => void;
    onRefresh: () => void;
    onOpenLink?: (link?: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
    all: 'All',
    appointment: 'Appointments',
    announcement: 'Announcements',
    urgent: 'Urgent',
    duty_assignment: 'Duty Assignments',
    parishioner: 'Parishioners',
    event: 'Events',
    system: 'System',
};

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
    notifications,
    onMarkRead,
    onMarkAllRead,
    onRefresh,
    onOpenLink,
}) => {
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [unreadOnly, setUnreadOnly] = useState(false);

    const unreadCount = useMemo(
        () => notifications.filter((n) => !n.read_at && !n.isRead).length,
        [notifications]
    );

    const filtered = useMemo(() => {
        return notifications.filter((n) => {
            const isUnread = !n.read_at && !n.isRead;
            if (unreadOnly && !isUnread) return false;
            if (categoryFilter !== 'all' && (n.category || 'system') !== categoryFilter) return false;
            return true;
        });
    }, [notifications, categoryFilter, unreadOnly]);

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-extrabold text-slate-900 font-serif tracking-tight">
                        Notifications
                    </h2>
                    {unreadCount > 0 && (
                        <span className="rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-bold">
                            {unreadCount} unread
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={onRefresh}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                        <RefreshCw className="size-3.5" />
                        <span>Refresh</span>
                    </button>
                    {unreadCount > 0 && (
                        <button
                            type="button"
                            onClick={onMarkAllRead}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                        >
                            <CheckCheck className="size-3.5 text-amber-300" />
                            <span>Mark All as Read</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Category & Unread Filter Bar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                    <Filter className="size-3.5 text-slate-400 mr-1" />
                    {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setCategoryFilter(key)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                categoryFilter === key
                                    ? 'bg-[#15284b] text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={unreadOnly}
                        onChange={(e) => setUnreadOnly(e.target.checked)}
                        className="rounded border-slate-300 text-[#15284b]"
                    />
                    <span>Unread only</span>
                </label>
            </div>

            {/* Notification List */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden divide-y divide-slate-100">
                {filtered.length === 0 ? (
                    <div className="p-12 text-center">
                        <Bell className="size-8 mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-700">No notifications</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                            {unreadOnly ? 'All notifications have been read.' : 'Nothing to show for this category yet.'}
                        </p>
                    </div>
                ) : (
                    filtered.map((notif) => {
                        const isUnread = !notif.read_at && !notif.isRead;
                        const catLabel = CATEGORY_LABELS[notif.category || 'system'] || notif.category || 'System';

                        return (
                            <div
                                key={notif.id}
                                onClick={() => {
                                    if (isUnread) onMarkRead(notif.id);
                                    if (notif.link && onOpenLink) onOpenLink(notif.link);
                                }}
                                className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors cursor-pointer hover:bg-slate-50 ${
                                    isUnread ? 'bg-amber-50/40' : 'bg-white'
                                }`}
                            >
                                <div className="flex items-start gap-3 min-w-0">
                                    <span
                                        className={`mt-1.5 size-2.5 rounded-full shrink-0 ${
                                            isUnread ? 'bg-amber-500' : 'bg-slate-300'
                                        }`}
                                    />
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-bold text-slate-900">{notif.title}</span>
                                            <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                                {catLabel}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                                            {notif.message}
                                        </p>
                                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                                            <Clock className="size-3" />
                                            <span>
                                                {notif.timestamp ||
                                                    (notif.created_at
                                                        ? new Date(notif.created_at).toLocaleString()
                                                        : '')}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="shrink-0">
                                    {isUnread ? (
                                        <button
                                            type="button"
                                            onClick={() => onMarkRead(notif.id)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                                        >
                                            <CheckCircle2 className="size-3.5 text-emerald-600" />
                                            <span>Mark read</span>
                                        </button>
                                    ) : (
                                        <span className="text-[10px] font-semibold text-slate-400">Read</span>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};
