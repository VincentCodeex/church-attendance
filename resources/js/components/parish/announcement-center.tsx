import React, { useEffect, useState } from 'react';
import {
    Megaphone,
    Plus,
    AlertTriangle,
    FileText,
    Globe,
    Lock,
    CheckCircle2,
    AlertCircle,
    X,
    Trash2,
    Archive,
    ExternalLink,
    Eye,
} from 'lucide-react';
import { AnnouncementRecord } from '@/types/parish';
import { isNotBlank } from '@/lib/validation';
import { PaginationBar } from '@/components/parish/pagination-bar';
import {
    apiCreateAnnouncement,
    apiDeleteAnnouncement,
    apiGetAnnouncements,
    apiMarkAnnouncementRead,
    apiUpdateAnnouncement,
} from '@/lib/parish-api';

interface AnnouncementCenterProps {
    canManage: boolean;
}

export const AnnouncementCenter: React.FC<AnnouncementCenterProps> = ({ canManage }) => {
    const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 8;
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Composer Modal
    const [showModal, setShowModal] = useState(false);
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('Holy Mass Announcements');
    const [content, setContent] = useState('');
    const [status, setStatus] = useState<'draft' | 'scheduled' | 'published' | 'archived'>('published');
    const [isUrgent, setIsUrgent] = useState(false);
    const [isPublic, setIsPublic] = useState(true);
    const [audienceType, setAudienceType] = useState<'all' | 'barangay' | 'ministry' | 'zone'>('all');
    const [targetAudience, setTargetAudience] = useState('');
    const [publishedAt, setPublishedAt] = useState('');
    const [expiresAt, setExpiresAt] = useState('');
    const [sendEmailAlert, setSendEmailAlert] = useState(false);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await apiGetAnnouncements({
                category: categoryFilter,
                status: canManage ? statusFilter : 'All',
            });
            setAnnouncements(res.announcements || []);
            setCategories(res.categories || []);
            setUnreadCount(res.unread_count || 0);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Unable to load announcements.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [categoryFilter, statusFilter]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        if (!isNotBlank(title) || title.trim().length < 3) {
            setFeedback({ type: 'error', text: 'Title must be at least 3 characters.' });
            return;
        }
        if (!isNotBlank(content) || content.trim().length < 5) {
            setFeedback({ type: 'error', text: 'Announcement content must be at least 5 characters.' });
            return;
        }
        if (publishedAt && expiresAt && expiresAt < publishedAt) {
            setFeedback({ type: 'error', text: 'Expiration date must be on or after the publish date.' });
            return;
        }
        setSaving(true);
        try {
            const fd = new FormData();
            fd.append('title', title.trim());
            fd.append('category', category);
            fd.append('content', content.trim());
            fd.append('status', status);
            fd.append('is_urgent', isUrgent ? '1' : '0');
            fd.append('is_public', isPublic ? '1' : '0');
            fd.append('audience_type', audienceType);
            if (audienceType !== 'all' && targetAudience.trim()) {
                fd.append('target_audience', targetAudience.trim());
            }
            if (publishedAt) fd.append('published_at', publishedAt);
            if (expiresAt) fd.append('expires_at', expiresAt);
            fd.append('send_email_alert', sendEmailAlert ? '1' : '0');
            if (imageFile) fd.append('image', imageFile);
            if (attachmentFile) fd.append('attachment', attachmentFile);

            const res = await apiCreateAnnouncement(fd);
            setFeedback({ type: 'success', text: res.message });
            setShowModal(false);
            setTitle('');
            setContent('');
            setImageFile(null);
            setAttachmentFile(null);
            await loadData();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to publish announcement.' });
        } finally {
            setSaving(false);
        }
    };

    const handleMarkRead = async (a: AnnouncementRecord) => {
        if (a.is_read) return;
        await apiMarkAnnouncementRead(a.id);
        setAnnouncements((prev) => prev.map((item) => (item.id === a.id ? { ...item, is_read: true, reads_count: item.reads_count + 1 } : item)));
        setUnreadCount((c) => Math.max(0, c - 1));
    };

    const handleArchive = async (a: AnnouncementRecord) => {
        const fd = new FormData();
        fd.append('status', a.status === 'archived' ? 'published' : 'archived');
        await apiUpdateAnnouncement(a.id, fd);
        await loadData();
    };

    const handleDelete = async (a: AnnouncementRecord) => {
        if (!confirm(`Delete announcement "${a.title}"?`)) return;
        await apiDeleteAnnouncement(a.id);
        await loadData();
    };

    const totalPages = Math.max(1, Math.ceil(announcements.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedAnnouncements = announcements.slice((safePage - 1) * pageSize, safePage * pageSize);

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900 font-serif tracking-tight">
                            Announcements
                        </h2>
                        {unreadCount > 0 && (
                            <span className="rounded-full bg-rose-600 text-white px-2 py-0.5 text-[10px] font-semibold">
                                {unreadCount} unread
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-slate-500">
                        {announcements.length} bulletins
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <a
                        href="/announcements"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700"
                    >
                        <Globe className="size-3.5 text-blue-600" />
                        <span>Public Bulletin Page</span>
                        <ExternalLink className="size-3" />
                    </a>
                    {canManage && (
                        <button
                            type="button"
                            onClick={() => setShowModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                        >
                            <Plus className="size-4" />
                            <span>Publish Announcement</span>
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

            {/* Filters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center gap-3">
                <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                    <option value="All">All 13 Categories</option>
                    {categories.map((c) => (
                        <option key={c} value={c}>{c}</option>
                    ))}
                </select>
                {canManage && (
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                    >
                        <option value="All">All Statuses</option>
                        <option value="published">Published</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="draft">Draft</option>
                        <option value="archived">Archived</option>
                    </select>
                )}
            </div>

            {/* Announcement Feed */}
            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                    Loading parish announcements...
                </div>
            ) : announcements.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                    <Megaphone className="size-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No announcements published yet</p>
                    <p className="text-xs text-slate-500">Check back for Mass schedule advisories, feast days, and parish updates.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {paginatedAnnouncements.map((a) => (
                        <div
                            key={a.id}
                            onClick={() => handleMarkRead(a)}
                            className={`rounded-2xl border p-5 shadow-xs transition-all space-y-3 ${
                                a.is_urgent
                                    ? 'border-rose-300 bg-rose-50/40'
                                    : !a.is_read
                                    ? 'border-amber-300 bg-amber-50/30'
                                    : 'border-slate-200 bg-white'
                            }`}
                        >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        {a.is_urgent && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                                                <AlertTriangle className="size-3" /> Urgent
                                            </span>
                                        )}
                                        {!a.is_read && (
                                            <span className="rounded-full bg-amber-500 text-slate-950 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                                                New
                                            </span>
                                        )}
                                        <span className="rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold">
                                            {a.category}
                                        </span>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-semibold">
                                            {a.is_public ? <Globe className="size-3 text-emerald-600" /> : <Lock className="size-3 text-amber-600" />}
                                            {a.is_public ? 'Public' : 'Members Only'}
                                        </span>
                                        {canManage && (
                                            <span className="rounded-full bg-slate-900 text-white px-2 py-0.5 text-[10px] font-bold uppercase">
                                                {a.status}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="font-black text-slate-900 text-lg font-serif">{a.title}</h3>
                                    <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                                        <span>By <strong>{a.author_name}</strong></span>
                                        <span>&bull;</span>
                                        <span>{a.published_at || a.created_at}</span>
                                        {a.target_audience && (
                                            <>
                                                <span>&bull;</span>
                                                <span className="font-semibold text-indigo-700">
                                                    Audience: {a.audience_type} ({a.target_audience})
                                                </span>
                                            </>
                                        )}
                                        <span className="inline-flex items-center gap-1 text-slate-400">
                                            <Eye className="size-3" /> {a.reads_count} read
                                        </span>
                                    </div>
                                </div>

                                {canManage && (
                                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                        <button
                                            type="button"
                                            onClick={() => handleArchive(a)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                        >
                                            <Archive className="size-3.5" />
                                            {a.status === 'archived' ? 'Restore' : 'Archive'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(a)}
                                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </div>
                                )}
                            </div>

                            {a.image_url && (
                                <img
                                    src={a.image_url}
                                    alt={a.title}
                                    className="rounded-xl max-h-72 object-cover border border-slate-200"
                                />
                            )}

                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">{a.content}</p>

                            {a.attachment_url && (
                                <a
                                    href={a.attachment_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                                >
                                    <FileText className="size-4" />
                                    <span>Download Attachment: {a.attachment_name || 'Document'}</span>
                                </a>
                            )}
                        </div>
                    ))}
                    <PaginationBar
                        currentPage={safePage}
                        totalItems={announcements.length}
                        pageSize={pageSize}
                        onPageChange={setCurrentPage}
                    />
                </div>
            )}

            {/* Publish Announcement Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh] overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-[#15284b] text-amber-300 flex items-center justify-center">
                                    <Megaphone className="size-4.5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 tracking-tight">Publish Announcement</h3>
                                    <p className="text-xs text-slate-500">Share updates with parishioners or the public bulletin</p>
                                </div>
                            </div>
                            <button onClick={() => setShowModal(false)} className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><X className="size-4.5" /></button>
                        </div>
                        <form onSubmit={handleCreate} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                                <div>
                                    <label className="parish-label">Title <span className="text-rose-500">*</span></label>
                                    <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Simbang Gabi Schedule 2026" className="parish-input" />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="parish-label">Category <span className="text-rose-500">*</span></label>
                                        <select value={category} onChange={(e) => setCategory(e.target.value)} className="parish-select">
                                            {(categories.length > 0 ? categories : ['Holy Mass Announcements', 'Mass Schedule Changes', 'Parish Activities', 'Feast Day Celebrations', 'Emergency Announcements']).map((c) => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="parish-label">Publication Status</label>
                                        <select value={status} onChange={(e) => setStatus(e.target.value as any)} className="parish-select">
                                            <option value="published">Publish Immediately</option>
                                            <option value="scheduled">Schedule for Later</option>
                                            <option value="draft">Save as Draft</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="parish-label">Content <span className="text-rose-500">*</span></label>
                                    <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write the parish announcement details..." className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:outline-none focus:ring-4 focus:ring-[#15284b]/10" />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="parish-label">Target Audience</label>
                                        <select value={audienceType} onChange={(e) => setAudienceType(e.target.value as any)} className="parish-select">
                                            <option value="all">All Parishioners</option>
                                            <option value="barangay">Specific Barangay</option>
                                            <option value="ministry">Specific Ministry</option>
                                            <option value="zone">Specific Pastoral Zone</option>
                                        </select>
                                    </div>
                                    {audienceType !== 'all' && (
                                        <div>
                                            <label className="parish-label">Target Value</label>
                                            <input value={targetAudience} onChange={(e) => setTargetAudience(e.target.value)} placeholder="Choir or Barangay Matti" className="parish-input" />
                                        </div>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="parish-label">Publish Date (Optional)</label>
                                        <input type="datetime-local" value={publishedAt} onChange={(e) => setPublishedAt(e.target.value)} className="parish-input" />
                                    </div>
                                    <div>
                                        <label className="parish-label">Expiration Date (Optional)</label>
                                        <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="parish-input" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="parish-label">Poster Image (Optional)</label>
                                        <input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files?.[0] || null)} className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-3 py-2 text-xs text-slate-600" />
                                    </div>
                                    <div>
                                        <label className="parish-label">PDF Attachment (Optional)</label>
                                        <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-3 py-2 text-xs text-slate-600" />
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-4 pt-1 text-xs">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} className="size-4 rounded" />
                                        <span className="font-semibold text-rose-700">Mark as Urgent</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="size-4 rounded" />
                                        <span className="font-medium text-slate-700">Show on Public Page</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={sendEmailAlert} onChange={(e) => setSendEmailAlert(e.target.checked)} className="size-4 rounded" />
                                        <span className="font-medium text-indigo-700">Email Active Members</span>
                                    </label>
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
                                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#15284b] text-xs font-semibold text-white hover:bg-[#1d396a] disabled:opacity-50 cursor-pointer shadow-xs">
                                    {saving ? 'Publishing...' : 'Save Announcement'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
