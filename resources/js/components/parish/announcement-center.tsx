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
    Edit2,
    Users,
} from 'lucide-react';
import { AnnouncementRecord } from '@/types/parish';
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

const AUDIENCE_LABELS: Record<string, string> = {
    all: 'Everyone (Logged-in Members)',
    parishioners: 'All Parishioners',
    staff: 'All Parish Staff',
    servants: 'All Ministry Servants',
    ministry: 'Specific Ministry / Ministries',
    barangay: 'Specific Barangay',
    zone: 'Specific Pastoral Zone',
};

export const AnnouncementCenter: React.FC<AnnouncementCenterProps> = ({ canManage }) => {
    const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [ministries, setMinistries] = useState<string[]>([]);
    const [canPublishBulletin, setCanPublishBulletin] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All');
    const [pubTypeFilter, setPubTypeFilter] = useState('All');
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Composer / Edit Modal
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('Holy Mass Announcements');
    const [content, setContent] = useState('');
    const [status, setStatus] = useState<'draft' | 'scheduled' | 'published' | 'archived'>('published');
    const [publicationType, setPublicationType] = useState<'public_bulletin' | 'targeted'>('targeted');
    const [isUrgent, setIsUrgent] = useState(false);
    const [audienceType, setAudienceType] = useState<'all' | 'parishioners' | 'staff' | 'servants' | 'ministry' | 'barangay' | 'zone'>('all');
    const [targetAudience, setTargetAudience] = useState('');
    const [selectedMinistries, setSelectedMinistries] = useState<string[]>([]);
    const [publishedAt, setPublishedAt] = useState('');
    const [expiresAt, setExpiresAt] = useState('');
    const [sendEmailAlert, setSendEmailAlert] = useState(false);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await apiGetAnnouncements({
                category: categoryFilter,
                status: canManage ? statusFilter : 'All',
                publication_type: canManage ? pubTypeFilter : 'All',
            });
            setAnnouncements(res.announcements || []);
            setCategories(res.categories || []);
            setMinistries(res.ministries || []);
            setCanPublishBulletin(Boolean(res.can_publish_public_bulletin));
            setUnreadCount(res.unread_count || 0);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Unable to load announcements.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [categoryFilter, statusFilter, pubTypeFilter]);

    const openCreateModal = () => {
        setEditingId(null);
        setTitle('');
        setCategory('Holy Mass Announcements');
        setContent('');
        setStatus('published');
        setPublicationType(canPublishBulletin ? 'public_bulletin' : 'targeted');
        setIsUrgent(false);
        setAudienceType('all');
        setTargetAudience('');
        setSelectedMinistries([]);
        setPublishedAt('');
        setExpiresAt('');
        setSendEmailAlert(false);
        setImageFile(null);
        setImagePreview(null);
        setAttachmentFile(null);
        setShowModal(true);
    };

    const openEditModal = (a: AnnouncementRecord) => {
        setEditingId(a.id);
        setTitle(a.title);
        setCategory(a.category);
        setContent(a.content);
        setStatus(a.status);
        const pubType = a.publication_type === 'public_bulletin' || a.is_public ? 'public_bulletin' : 'targeted';
        setPublicationType(pubType);
        setIsUrgent(a.is_urgent);
        setAudienceType((a.audience_type as any) || 'all');
        setTargetAudience(a.target_audience || '');
        setSelectedMinistries(a.audience_type === 'ministry' ? (a.target_audiences || (a.target_audience ? [a.target_audience] : [])) : []);
        setPublishedAt(a.published_at ? a.published_at.replace(' ', 'T').slice(0, 16) : '');
        setExpiresAt(a.expires_at ? a.expires_at.replace(' ', 'T').slice(0, 16) : '');
        setSendEmailAlert(false);
        setImageFile(null);
        setImagePreview(a.image_url || null);
        setAttachmentFile(null);
        setShowModal(true);
    };

    const handleImageSelect = (file: File | null) => {
        setImageFile(file);
        if (file) {
            setImagePreview(URL.createObjectURL(file));
        } else {
            setImagePreview(null);
        }
    };

    const toggleMinistry = (name: string) => {
        setSelectedMinistries((prev) =>
            prev.includes(name) ? prev.filter((m) => m !== name) : [...prev, name]
        );
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (publicationType === 'targeted' && audienceType === 'ministry' && selectedMinistries.length === 0 && !targetAudience.trim()) {
            setFeedback({ type: 'error', text: 'Select at least one target ministry.' });
            return;
        }
        setSaving(true);
        setFeedback(null);
        try {
            const fd = new FormData();
            fd.append('title', title.trim());
            fd.append('category', category);
            fd.append('content', content.trim());
            fd.append('status', status);
            fd.append('publication_type', publicationType);
            fd.append('is_public', publicationType === 'public_bulletin' ? '1' : '0');
            fd.append('is_urgent', isUrgent ? '1' : '0');
            fd.append('audience_type', publicationType === 'public_bulletin' ? 'all' : audienceType);

            if (publicationType === 'targeted') {
                if (audienceType === 'ministry') {
                    const list = selectedMinistries.length > 0 ? selectedMinistries : [targetAudience.trim()].filter(Boolean);
                    fd.append('target_audiences', JSON.stringify(list));
                    if (list[0]) fd.append('target_audience', list[0]);
                } else if (['barangay', 'zone'].includes(audienceType) && targetAudience.trim()) {
                    fd.append('target_audience', targetAudience.trim());
                    fd.append('target_audiences', JSON.stringify([targetAudience.trim()]));
                }
            }

            if (publishedAt) fd.append('published_at', publishedAt);
            if (expiresAt) fd.append('expires_at', expiresAt);
            if (!editingId) fd.append('send_email_alert', sendEmailAlert ? '1' : '0');
            if (imageFile) fd.append('image', imageFile);
            if (attachmentFile) fd.append('attachment', attachmentFile);

            const res = editingId
                ? await apiUpdateAnnouncement(editingId, fd)
                : await apiCreateAnnouncement(fd);

            setFeedback({ type: 'success', text: res.message });
            setShowModal(false);
            setEditingId(null);
            await loadData();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to save announcement.' });
        } finally {
            setSaving(false);
        }
    };

    const handleMarkRead = async (a: AnnouncementRecord) => {
        if (a.is_read) return;
        await apiMarkAnnouncementRead(a.id);
        setAnnouncements((prev) =>
            prev.map((item) => (item.id === a.id ? { ...item, is_read: true, reads_count: item.reads_count + 1 } : item))
        );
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

    const describeAudience = (a: AnnouncementRecord) => {
        if (a.publication_type === 'public_bulletin' || a.is_public) return 'Public Bulletin (Everyone)';
        if (a.audience_type === 'all') return 'All Logged-In Members';
        if (a.audience_type === 'parishioners') return 'All Parishioners';
        if (a.audience_type === 'staff') return 'All Staff';
        if (a.audience_type === 'servants') return 'All Servants';
        const targets = a.target_audiences?.length ? a.target_audiences.join(', ') : a.target_audience;
        return targets ? `${a.audience_type}: ${targets}` : a.audience_type;
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <h2 className="text-xl font-extrabold text-slate-900 font-serif tracking-tight">
                        Announcements
                    </h2>
                    {unreadCount > 0 && (
                        <span className="rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-extrabold">
                            {unreadCount} unread
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <a
                        href="/announcements"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
                    >
                        <Globe className="size-3.5 text-blue-600" />
                        <span>Public Bulletin</span>
                        <ExternalLink className="size-3" />
                    </a>
                    {canManage && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 rounded-xl btn-parish-primary px-4 py-2 text-xs font-bold cursor-pointer"
                        >
                            <Plus className="size-4 text-amber-300" />
                            <span>New Announcement</span>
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

            {/* Filters (Glassmorphic responsive stack on mobile) */}
            <div className="rounded-2xl glass-card p-3.5 grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
                <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full sm:w-auto rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                    <option value="All">All Categories</option>
                    {categories.map((c) => (
                        <option key={c} value={c}>{c}</option>
                    ))}
                </select>
                {canManage && (
                    <>
                        <select
                            value={pubTypeFilter}
                            onChange={(e) => setPubTypeFilter(e.target.value)}
                            className="w-full sm:w-auto rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                        >
                            <option value="All">All Visibility Types</option>
                            <option value="public_bulletin">Public Bulletins</option>
                            <option value="targeted">Targeted Announcements</option>
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-full sm:w-auto rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                        >
                            <option value="All">All Statuses</option>
                            <option value="published">Published</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="draft">Draft</option>
                            <option value="archived">Archived</option>
                        </select>
                    </>
                )}
            </div>

            {/* Announcement Feed */}
            {loading ? (
                <div className="space-y-3">
                    {[1, 2].map((s) => (
                        <div key={s} className="rounded-2xl glass-card p-5 space-y-3">
                            <div className="h-4 w-32 rounded-lg parish-skeleton" />
                            <div className="h-5 w-2/3 rounded-lg parish-skeleton" />
                            <div className="h-12 w-full rounded-xl parish-skeleton" />
                        </div>
                    ))}
                </div>
            ) : announcements.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                    <Megaphone className="size-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No announcements available</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {announcements.map((a) => {
                        const isBulletin = a.publication_type === 'public_bulletin' || a.is_public;
                        return (
                            <div
                                key={a.id}
                                onClick={() => handleMarkRead(a)}
                                className={`rounded-2xl p-4 sm:p-5 glass-card glass-card-hover space-y-3 ${
                                    a.is_urgent
                                        ? 'ring-1 ring-rose-300 bg-rose-50/70'
                                        : !a.is_read
                                        ? 'ring-1 ring-amber-300 bg-amber-50/60'
                                        : ''
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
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
                                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                isBulletin
                                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                                            }`}>
                                                {isBulletin ? <Globe className="size-3 text-emerald-600" /> : <Lock className="size-3 text-amber-600" />}
                                                {isBulletin ? 'Public Bulletin' : 'Targeted'}
                                            </span>
                                            {canManage && (
                                                <span className="rounded-full bg-slate-900 text-white px-2 py-0.5 text-[10px] font-bold uppercase">
                                                    {a.status}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="font-black text-slate-900 text-base sm:text-lg font-serif">{a.title}</h3>
                                        <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                                            <span>By <strong>{a.author_name}</strong></span>
                                            <span>&bull;</span>
                                            <span>{a.published_at || a.created_at}</span>
                                            {a.expires_at && (
                                                <>
                                                    <span>&bull;</span>
                                                    <span>Expires: {a.expires_at}</span>
                                                </>
                                            )}
                                            <span>&bull;</span>
                                            <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                                                <Users className="size-3" /> {describeAudience(a)}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-slate-400">
                                                <Eye className="size-3" /> {a.reads_count}
                                            </span>
                                        </div>
                                    </div>

                                    {canManage && (
                                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap" onClick={(e) => e.stopPropagation()}>
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(a)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                            >
                                                <Edit2 className="size-3.5" /> Edit
                                            </button>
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
                                                aria-label="Delete announcement"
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
                                        className="rounded-xl max-h-72 w-full sm:w-auto object-cover border border-slate-200"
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
                                        <span className="truncate max-w-[240px] sm:max-w-none">{a.attachment_name || 'Download Attachment'}</span>
                                    </a>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Create / Edit Announcement Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop p-3 sm:p-4">
                    <div className="w-full max-w-xl rounded-3xl glass-modal p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">
                                {editingId ? 'Edit Announcement' : 'New Announcement'}
                            </h3>
                            <button onClick={() => setShowModal(false)} className="cursor-pointer p-1"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                            {/* Publication Type Toggle */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setPublicationType('targeted')}
                                    className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                                        publicationType === 'targeted'
                                            ? 'border-[#15284b] bg-indigo-50/60 ring-1 ring-[#15284b]'
                                            : 'border-slate-200 bg-white hover:bg-slate-50'
                                    }`}
                                >
                                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                        <Lock className="size-3.5 text-amber-600" /> Targeted Announcement
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                        Private to selected audience or ministry
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    disabled={!canPublishBulletin}
                                    onClick={() => canPublishBulletin && setPublicationType('public_bulletin')}
                                    className={`rounded-xl border p-3 text-left transition ${
                                        !canPublishBulletin
                                            ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                                            : publicationType === 'public_bulletin'
                                            ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600 cursor-pointer'
                                            : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                                    }`}
                                >
                                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                        <Globe className="size-3.5 text-emerald-600" /> Public Bulletin
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                        {canPublishBulletin ? 'Shown on Login Page & all feeds' : 'Super Admin only'}
                                    </div>
                                </button>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Title *</label>
                                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Altar Servers Recollection" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Category *</label>
                                    <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                        {(categories.length > 0 ? categories : ['Holy Mass Announcements', 'Mass Schedule Changes', 'Parish Activities', 'Feast Day Celebrations', 'Ministry Meetings', 'Emergency Announcements']).map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Status</label>
                                    <select value={status} onChange={(e) => setStatus(e.target.value as any)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                        <option value="published">Publish Now</option>
                                        <option value="scheduled">Schedule for Later</option>
                                        <option value="draft">Draft</option>
                                        {editingId && <option value="archived">Archived</option>}
                                    </select>
                                </div>
                            </div>

                            {/* Targeted Audience Controls */}
                            {publicationType === 'targeted' && (
                                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Target Audience</label>
                                        <select value={audienceType} onChange={(e) => setAudienceType(e.target.value as any)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                            {Object.entries(AUDIENCE_LABELS).map(([k, v]) => (
                                                <option key={k} value={k}>{v}</option>
                                            ))}
                                        </select>
                                    </div>
                                    {audienceType === 'ministry' && (
                                        <div>
                                            <label className="block font-bold text-slate-700 mb-1.5">Select Target Ministries *</label>
                                            <div className="flex flex-wrap gap-1.5">
                                                {(ministries.length > 0 ? ministries : ['Altar Server', 'Choir', 'Lector & Commentator', 'LML', 'Lourdes', 'SocCom', 'Usher']).map((m) => {
                                                    const active = selectedMinistries.includes(m);
                                                    return (
                                                        <button
                                                            key={m}
                                                            type="button"
                                                            onClick={() => toggleMinistry(m)}
                                                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                                                active
                                                                    ? 'bg-[#15284b] text-white border-[#15284b]'
                                                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                                            }`}
                                                        >
                                                            {m}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                    {['barangay', 'zone'].includes(audienceType) && (
                                        <div>
                                            <label className="block font-bold text-slate-700 mb-1">
                                                {audienceType === 'barangay' ? 'Barangay Name *' : 'Pastoral Zone *'}
                                            </label>
                                            <input
                                                required
                                                value={targetAudience}
                                                onChange={(e) => setTargetAudience(e.target.value)}
                                                placeholder={audienceType === 'barangay' ? 'e.g. Tres de Mayo' : 'e.g. Zone 1'}
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Content *</label>
                                <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write announcement details..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Publish Date (Optional)</label>
                                    <input type="datetime-local" value={publishedAt} onChange={(e) => setPublishedAt(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Expiration Date (Optional)</label>
                                    <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Cover Image (Max 5MB)</label>
                                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => handleImageSelect(e.target.files?.[0] || null)} className="w-full text-[11px]" />
                                    {imagePreview && (
                                        <img src={imagePreview} alt="Preview" className="mt-2 h-20 rounded-xl object-cover border border-slate-200" />
                                    )}
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">PDF / Doc Attachment (Max 10MB)</label>
                                    <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} className="w-full text-[11px]" />
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-4 pt-1">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} />
                                    <span className="font-bold text-rose-700">Mark as Urgent</span>
                                </label>
                                {!editingId && (
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={sendEmailAlert} onChange={(e) => setSendEmailAlert(e.target.checked)} />
                                        <span className="font-semibold text-indigo-700">Email Targeted Recipients</span>
                                    </label>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#15284b] text-white font-bold hover:bg-[#1d396a] disabled:opacity-50 cursor-pointer">
                                    {saving ? 'Saving...' : editingId ? 'Update Announcement' : 'Publish'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
