import React, { useEffect, useState } from 'react';
import {
    Users,
    Plus,
    UserPlus,
    ArrowRightLeft,
    Trash2,
    CheckCircle2,
    AlertCircle,
    X,
    Calendar,
    Shield,
} from 'lucide-react';
import { MinistryRecord, Parishioner } from '@/types/parish';
import { isValidFamilyName, sanitizeFamilyName } from '@/lib/validation';
import {
    apiAddMinistryMember,
    apiCreateMinistry,
    apiGetMinistries,
    apiRemoveMinistryMember,
    apiTransferMinistryMember,
    apiUpdateMinistry,
} from '@/lib/parish-api';

interface MinistryManagementProps {
    parishioners: Parishioner[];
    canManage: boolean;
    onStateRefresh?: () => void;
}

export const MinistryManagement: React.FC<MinistryManagementProps> = ({
    parishioners,
    canManage,
    onStateRefresh,
}) => {
    const [ministries, setMinistries] = useState<MinistryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Create/Edit Ministry
    const [showMinistryModal, setShowMinistryModal] = useState(false);
    const [editingMinistry, setEditingMinistry] = useState<MinistryRecord | null>(null);
    const [mName, setMName] = useState('');
    const [mDesc, setMDesc] = useState('');
    const [mCoordId, setMCoordId] = useState('');
    const [mSchedule, setMSchedule] = useState('');

    // Assign Member Modal
    const [assignMinistry, setAssignMinistry] = useState<MinistryRecord | null>(null);
    const [selectedParishionerId, setSelectedParishionerId] = useState('');
    const [roleInMinistry, setRoleInMinistry] = useState('Member');
    const [isPrimary, setIsPrimary] = useState(false);

    // Transfer Modal
    const [transferCtx, setTransferCtx] = useState<{ from: MinistryRecord; memberId: string; memberName: string } | null>(null);
    const [targetMinistryId, setTargetMinistryId] = useState('');

    const loadMinistries = async () => {
        setLoading(true);
        try {
            const res = await apiGetMinistries();
            setMinistries(res.ministries || []);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Unable to load ministries.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadMinistries();
    }, []);

    const handleSaveMinistry = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        if (!isValidFamilyName(mName) || mName.trim().length < 2) {
            setFeedback({ type: 'error', text: 'Ministry name must contain letters and valid punctuation only.' });
            return;
        }
        try {
            const payload = {
                name: mName.trim(),
                description: mDesc.trim(),
                coordinator_parishioner_id: mCoordId || null,
                meeting_schedule: mSchedule.trim(),
            };
            if (editingMinistry) {
                await apiUpdateMinistry(editingMinistry.id, payload);
                setFeedback({ type: 'success', text: `Updated ministry "${mName}".` });
            } else {
                await apiCreateMinistry(payload);
                setFeedback({ type: 'success', text: `Created ministry "${mName}".` });
            }
            setShowMinistryModal(false);
            await loadMinistries();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to save ministry.' });
        }
    };

    const handleAssignMember = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!assignMinistry || !selectedParishionerId) return;
        try {
            const res = await apiAddMinistryMember(assignMinistry.id, {
                parishioner_id: selectedParishionerId,
                role_in_ministry: roleInMinistry,
                is_primary: isPrimary,
            });
            setFeedback({ type: 'success', text: res.message });
            setAssignMinistry(null);
            setSelectedParishionerId('');
            await loadMinistries();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to assign member.' });
        }
    };

    const handleRemoveMember = async (ministry: MinistryRecord, pid: string, name: string) => {
        if (!confirm(`Remove ${name} from ${ministry.name}? They will remain a registered parishioner.`)) return;
        try {
            const res = await apiRemoveMinistryMember(ministry.id, pid);
            setFeedback({ type: 'success', text: res.message });
            await loadMinistries();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to remove member.' });
        }
    };

    const handleTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!transferCtx || !targetMinistryId) return;
        try {
            const res = await apiTransferMinistryMember(transferCtx.from.id, {
                parishioner_id: transferCtx.memberId,
                target_ministry_id: Number(targetMinistryId),
            });
            setFeedback({ type: 'success', text: res.message });
            setTransferCtx(null);
            setTargetMinistryId('');
            await loadMinistries();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Transfer failed.' });
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 font-serif tracking-tight">
                        Ministries
                    </h2>
                    <p className="text-xs text-slate-500">
                        {ministries.length} active ministries
                    </p>
                </div>
                {canManage && (
                    <button
                        type="button"
                        onClick={() => {
                            setEditingMinistry(null);
                            setMName('');
                            setMDesc('');
                            setMCoordId('');
                            setMSchedule('');
                            setShowMinistryModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                    >
                        <Plus className="size-4" />
                        <span>Add Ministry</span>
                    </button>
                )}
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

            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                    Loading parish ministries...
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {ministries.map((m) => (
                        <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="font-bold text-slate-900 text-base font-serif">{m.name}</h3>
                                        <span className="rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 text-[10px] font-bold">
                                            {m.members_count} members
                                        </span>
                                        <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                                            {m.attendance_count} check-ins
                                        </span>
                                    </div>
                                    {m.description && <p className="text-xs text-slate-500 mt-1">{m.description}</p>}
                                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 mt-2">
                                        <span className="inline-flex items-center gap-1">
                                            <Shield className="size-3.5 text-amber-600" />
                                            Coordinator: <strong>{m.coordinator_name}</strong>
                                        </span>
                                        {m.meeting_schedule && (
                                            <span className="inline-flex items-center gap-1">
                                                <Calendar className="size-3.5 text-indigo-600" />
                                                {m.meeting_schedule}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {canManage && (
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAssignMinistry(m);
                                                setSelectedParishionerId('');
                                                setRoleInMinistry('Member');
                                                setIsPrimary(false);
                                            }}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold cursor-pointer"
                                        >
                                            <UserPlus className="size-3.5" /> Assign
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingMinistry(m);
                                                setMName(m.name);
                                                setMDesc(m.description || '');
                                                setMCoordId(m.coordinator_parishioner_id || '');
                                                setMSchedule(m.meeting_schedule || '');
                                                setShowMinistryModal(true);
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold cursor-pointer"
                                        >
                                            Edit
                                        </button>
                                    </div>
                                )}
                            </div>

                            {m.members.length === 0 ? (
                                <p className="text-xs text-slate-400 italic">No members assigned yet.</p>
                            ) : (
                                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100">
                                    {m.members.map((mem) => (
                                        <div key={mem.id} className="px-3 py-2 flex items-center justify-between text-xs">
                                            <div>
                                                <span className="font-bold text-slate-900">{mem.name}</span>
                                                <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                                    {mem.role_in_ministry}
                                                </span>
                                                <div className="text-[10px] text-slate-500">
                                                    {mem.memberId} &bull; {mem.zone}
                                                </div>
                                            </div>
                                            {canManage && (
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setTransferCtx({ from: m, memberId: mem.id, memberName: mem.name });
                                                            setTargetMinistryId('');
                                                        }}
                                                        className="text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                                        title="Transfer to another ministry"
                                                    >
                                                        <ArrowRightLeft className="size-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveMember(m, mem.id, mem.name)}
                                                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                                        title="Remove from ministry"
                                                    >
                                                        <Trash2 className="size-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Create / Edit Ministry Modal */}
            {showMinistryModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">
                                {editingMinistry ? `Edit ${editingMinistry.name}` : 'Create Parish Ministry'}
                            </h3>
                            <button onClick={() => setShowMinistryModal(false)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleSaveMinistry} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Ministry Name *</label>
                                <input required value={mName} onChange={(e) => setMName(sanitizeFamilyName(e.target.value))} placeholder="e.g. Choir" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Ministry Coordinator</label>
                                <select value={mCoordId} onChange={(e) => setMCoordId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                    <option value="">-- Unassigned --</option>
                                    {parishioners.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name} ({p.memberId})</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Meeting / Practice Schedule</label>
                                <input value={mSchedule} onChange={(e) => setMSchedule(e.target.value)} placeholder="e.g. Every Saturday, 3:00 PM" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Description</label>
                                <textarea rows={3} value={mDesc} onChange={(e) => setMDesc(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                            </div>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setShowMinistryModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" className="px-5 py-2 rounded-xl bg-[#15284b] text-white font-bold cursor-pointer">Save Ministry</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Assign Parishioner Modal */}
            {assignMinistry && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Assign Member to {assignMinistry.name}</h3>
                            <button onClick={() => setAssignMinistry(null)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleAssignMember} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Select Registered Parishioner *</label>
                                <select required value={selectedParishionerId} onChange={(e) => setSelectedParishionerId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                    <option value="">-- Choose Parishioner --</option>
                                    {parishioners.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name} ({p.memberId}) — Current: {p.ministry || 'None'}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Role in Ministry</label>
                                <select value={roleInMinistry} onChange={(e) => setRoleInMinistry(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                    {['Member', 'Coordinator', 'Assistant Coordinator', 'Secretary', 'Senior Server', 'Choir Leader'].map((r) => (
                                        <option key={r} value={r}>{r}</option>
                                    ))}
                                </select>
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} />
                                <span className="font-semibold text-slate-700">Set as Primary Ministry</span>
                            </label>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setAssignMinistry(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer">Assign Member</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Transfer Member Modal */}
            {transferCtx && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Transfer {transferCtx.memberName}</h3>
                            <button onClick={() => setTransferCtx(null)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
                        </div>
                        <form onSubmit={handleTransfer} className="space-y-3 text-xs">
                            <p className="text-slate-600">Transferring from <strong>{transferCtx.from.name}</strong> to:</p>
                            <select required value={targetMinistryId} onChange={(e) => setTargetMinistryId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                                <option value="">-- Choose Target Ministry --</option>
                                {ministries.filter((m) => m.id !== transferCtx.from.id).map((m) => (
                                    <option key={m.id} value={m.id}>{m.name}</option>
                                ))}
                            </select>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setTransferCtx(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">Cancel</button>
                                <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 text-white font-bold cursor-pointer">Confirm Transfer</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
