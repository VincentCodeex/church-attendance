import React, { useEffect, useState } from 'react';
import {
    Home,
    Plus,
    Search,
    Users,
    MapPin,
    Phone,
    Download,
    Trash2,
    UserPlus,
    X,
    CheckCircle2,
    AlertCircle,
    Crown,
    Edit2,
} from 'lucide-react';
import { HouseholdRecord, PARISH_ZONES_AND_GKKS, Parishioner, ZoneType } from '@/types/parish';
import { isValidFamilyName, isValidPhPhone, sanitizeDigits, sanitizeFamilyName } from '@/lib/validation';
import { PaginationBar } from '@/components/parish/pagination-bar';
import {
    apiAddHouseholdMember,
    apiCreateHousehold,
    apiDeleteHousehold,
    apiGetHouseholds,
    apiRemoveHouseholdMember,
    apiUpdateHousehold,
} from '@/lib/parish-api';

interface HouseholdManagementProps {
    parishioners: Parishioner[];
    canManage: boolean;
    onStateRefresh?: () => void;
}

export const HouseholdManagement: React.FC<HouseholdManagementProps> = ({
    parishioners,
    canManage,
    onStateRefresh,
}) => {
    const [households, setHouseholds] = useState<HouseholdRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [zoneFilter, setZoneFilter] = useState('All');
    const [barangayFilter, setBarangayFilter] = useState('All');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 8;
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Create / Edit Modal
    const [showFormModal, setShowFormModal] = useState(false);
    const [editingHousehold, setEditingHousehold] = useState<HouseholdRecord | null>(null);
    const [familyName, setFamilyName] = useState('');
    const [representativeId, setRepresentativeId] = useState('');
    const [address, setAddress] = useState('');
    const [barangay, setBarangay] = useState('');
    const [zone, setZone] = useState<ZoneType>('Zone 1');
    const [gkk, setGkk] = useState<string>(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
    const [contactNumber, setContactNumber] = useState('');
    const [notes, setNotes] = useState('');
    const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);

    // Add Member Modal
    const [addingToHousehold, setAddingToHousehold] = useState<HouseholdRecord | null>(null);
    const [memberToAdd, setMemberToAdd] = useState('');
    const [memberRole, setMemberRole] = useState('Member');
    const [setAsRep, setSetAsRep] = useState(false);

    const loadHouseholds = async () => {
        setLoading(true);
        try {
            const res = await apiGetHouseholds();
            setHouseholds(res.households || []);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Unable to load households.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadHouseholds();
    }, []);

    const openCreateModal = () => {
        setEditingHousehold(null);
        setFamilyName('');
        setRepresentativeId('');
        setAddress('');
        setBarangay('');
        setZone('Zone 1');
        setGkk(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
        setContactNumber('');
        setNotes('');
        setSelectedMemberIds([]);
        setShowFormModal(true);
    };

    const openEditModal = (h: HouseholdRecord) => {
        setEditingHousehold(h);
        setFamilyName(h.family_name);
        setRepresentativeId(h.representative_parishioner_id || '');
        setAddress(h.address || '');
        setBarangay(h.barangay || '');
        setZone((h.zone as ZoneType) || 'Zone 1');
        setGkk(h.gkk || PARISH_ZONES_AND_GKKS['Zone 1'][0]);
        setContactNumber(h.contact_number || '');
        setNotes(h.notes || '');
        setSelectedMemberIds(h.members.map((m) => m.id));
        setShowFormModal(true);
    };

    const handleSaveHousehold = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);

        if (!isValidFamilyName(familyName)) {
            setFeedback({ type: 'error', text: 'Household name must contain letters and valid name punctuation only.' });
            return;
        }
        const cleanPhone = sanitizeDigits(contactNumber, 11);
        if (cleanPhone && !isValidPhPhone(cleanPhone)) {
            setFeedback({ type: 'error', text: 'Contact number must be an 11-digit Philippine mobile number starting with 09.' });
            return;
        }

        setSaving(true);
        try {
            const payload = {
                family_name: familyName.trim(),
                representative_parishioner_id: representativeId || null,
                address: address.trim(),
                barangay: barangay.trim(),
                zone,
                gkk,
                contact_number: cleanPhone,
                notes: notes.trim(),
                member_ids: selectedMemberIds,
            };
            if (editingHousehold) {
                const res = await apiUpdateHousehold(editingHousehold.id, payload);
                setFeedback({ type: 'success', text: res.message });
            } else {
                const res = await apiCreateHousehold(payload);
                setFeedback({ type: 'success', text: res.message });
            }
            setShowFormModal(false);
            await loadHouseholds();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to save household.' });
        } finally {
            setSaving(false);
        }
    };

    const handleAddMember = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!addingToHousehold || !memberToAdd) return;
        setSaving(true);
        try {
            const res = await apiAddHouseholdMember(addingToHousehold.id, {
                parishioner_id: memberToAdd,
                household_role: memberRole,
                set_as_representative: setAsRep,
            });
            setFeedback({ type: 'success', text: res.message });
            setAddingToHousehold(null);
            setMemberToAdd('');
            setMemberRole('Member');
            setSetAsRep(false);
            await loadHouseholds();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to link member.' });
        } finally {
            setSaving(false);
        }
    };

    const handleRemoveMember = async (householdId: number, parishionerId: string, name: string) => {
        if (!confirm(`Remove ${name} from this household? Their parishioner account will remain intact.`)) return;
        try {
            const res = await apiRemoveHouseholdMember(householdId, parishionerId);
            setFeedback({ type: 'success', text: res.message });
            await loadHouseholds();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to remove member.' });
        }
    };

    const handleDeleteHousehold = async (h: HouseholdRecord) => {
        if (!confirm(`Delete household "${h.family_name}"? Members will be unlinked but not deleted.`)) return;
        try {
            const res = await apiDeleteHousehold(h.id);
            setFeedback({ type: 'success', text: res.message });
            await loadHouseholds();
            onStateRefresh?.();
        } catch (err: any) {
            setFeedback({ type: 'error', text: err.message || 'Failed to delete household.' });
        }
    };

    const barangays = Array.from(new Set(households.map((h) => h.barangay).filter(Boolean))).sort();
    const filtered = households.filter((h) => {
        if (zoneFilter !== 'All' && h.zone !== zoneFilter) return false;
        if (barangayFilter !== 'All' && h.barangay !== barangayFilter) return false;
        if (search.trim()) {
            const q = search.toLowerCase();
            return (
                h.family_name.toLowerCase().includes(q) ||
                h.household_code.toLowerCase().includes(q) ||
                (h.barangay || '').toLowerCase().includes(q) ||
                (h.representative_name || '').toLowerCase().includes(q) ||
                h.members.some((m) => m.name.toLowerCase().includes(q))
            );
        }
        return true;
    });

    const totalLinkedMembers = households.reduce((acc, h) => acc + h.members_count, 0);
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedHouseholds = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 font-serif tracking-tight">
                        Households
                    </h2>
                    <p className="text-xs text-slate-500">
                        {households.length} households &bull; {totalLinkedMembers} linked members
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {canManage && (
                        <>
                            <a
                                href="/api/parish/households/export"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs"
                            >
                                <Download className="size-3.5 text-emerald-600" />
                                <span>Export CSV</span>
                            </a>
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                            >
                                <Plus className="size-4" />
                                <span>Register Household</span>
                            </button>
                        </>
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
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                        ) : (
                            <AlertCircle className="size-4 text-rose-600 shrink-0" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                    <button onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {/* KPI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Registered Households</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">{households.length}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Linked Parishioners</div>
                    <div className="text-2xl font-black text-indigo-700 mt-1">{totalLinkedMembers}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Average Family Size</div>
                    <div className="text-2xl font-black text-emerald-700 mt-1">
                        {households.length > 0 ? (totalLinkedMembers / households.length).toFixed(1) : '0.0'}
                    </div>
                </div>
            </div>

            {/* Search & Filters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="relative">
                    <Search className="size-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search family name, code, barangay, or member..."
                        className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#15284b]"
                    />
                </div>
                <select
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                    <option value="All">All Pastoral Zones</option>
                    {['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5'].map((z) => (
                        <option key={z} value={z}>{z}</option>
                    ))}
                </select>
                <select
                    value={barangayFilter}
                    onChange={(e) => setBarangayFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                    <option value="All">All Barangays</option>
                    {barangays.map((b) => (
                        <option key={b} value={b}>{b}</option>
                    ))}
                </select>
            </div>

            {/* Household Cards */}
            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                    Loading parish households...
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                    <Home className="size-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No households found</p>
                    <p className="text-xs text-slate-500">
                        {canManage ? 'Click "Register Household" to organize parish families and assign representatives.' : 'Your account has not been linked to a family household yet.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {paginatedHouseholds.map((h) => (
                        <div key={h.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                                <div className="flex items-start gap-3">
                                    <div className="size-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
                                        <Home className="size-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h3 className="font-bold text-slate-900 text-base font-serif">{h.family_name}</h3>
                                            <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                                                {h.household_code}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
                                            <MapPin className="size-3 text-slate-400" />
                                            <span>{h.barangay || 'Barangay unspecified'}</span>
                                            <span>&bull;</span>
                                            <span>{h.zone || 'Zone unspecified'}</span>
                                            {h.gkk && <span>({h.gkk})</span>}
                                        </div>
                                        {h.address && <p className="text-[11px] text-slate-500 mt-0.5">{h.address}</p>}
                                    </div>
                                </div>
                                {canManage && (
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAddingToHousehold(h);
                                                setMemberToAdd('');
                                            }}
                                            className="p-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                            title="Add Family Member"
                                        >
                                            <UserPlus className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(h)}
                                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                                            title="Edit Household"
                                        >
                                            <Edit2 className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteHousehold(h)}
                                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                            title="Delete Household"
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                <div className="flex items-center gap-1.5 text-slate-700">
                                    <Crown className="size-3.5 text-amber-600" />
                                    <span className="font-semibold">Representative:</span>
                                    <span className="font-bold text-slate-900">{h.representative_name || 'Not assigned'}</span>
                                </div>
                                {h.contact_number && (
                                    <span className="inline-flex items-center gap-1 text-slate-600 font-mono text-[11px]">
                                        <Phone className="size-3" /> {h.contact_number}
                                    </span>
                                )}
                            </div>

                            <div className="space-y-2">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                    <Users className="size-3" /> Household Members ({h.members_count})
                                </div>
                                {h.members.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic">No members linked yet.</p>
                                ) : (
                                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                                        {h.members.map((m) => (
                                            <div key={m.id} className="px-3 py-2 flex items-center justify-between text-xs">
                                                <div>
                                                    <span className="font-bold text-slate-900">{m.name}</span>
                                                    <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                                        {m.household_role}
                                                    </span>
                                                    <div className="text-[10px] text-slate-500">
                                                        {m.memberId} &bull; Ministry: {m.ministry || 'None'}
                                                    </div>
                                                </div>
                                                {canManage && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveMember(h.id, m.id, m.name)}
                                                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                                                    >
                                                        Remove
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
                <PaginationBar
                    currentPage={safePage}
                    totalItems={filtered.length}
                    pageSize={pageSize}
                    onPageChange={setCurrentPage}
                />
                </div>
            )}

            {/* Create/Edit Household Modal */}
            {showFormModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh] overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70 flex items-center justify-center">
                                    <Home className="size-4.5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 tracking-tight">
                                        {editingHousehold ? 'Edit Household' : 'Register Household'}
                                    </h3>
                                    <p className="text-xs text-slate-500">Family census record &amp; linked members</p>
                                </div>
                            </div>
                            <button onClick={() => setShowFormModal(false)} className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
                                <X className="size-4.5" />
                            </button>
                        </div>
                        <form onSubmit={handleSaveHousehold} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="sm:col-span-2">
                                        <label className="parish-label">Family / Household Name <span className="text-rose-500">*</span></label>
                                        <input
                                            type="text"
                                            required
                                            value={familyName}
                                            onChange={(e) => setFamilyName(sanitizeFamilyName(e.target.value))}
                                            placeholder="Dela Cruz Family"
                                            className="parish-input"
                                        />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="parish-label">Household Representative</label>
                                        <select
                                            value={representativeId}
                                            onChange={(e) => setRepresentativeId(e.target.value)}
                                            className="parish-select"
                                        >
                                            <option value="">Select parishioner (optional)</option>
                                            {parishioners.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name} ({p.memberId})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="parish-label">Barangay</label>
                                        <input
                                            type="text"
                                            value={barangay}
                                            onChange={(e) => setBarangay(e.target.value)}
                                            placeholder="Brgy. Matti"
                                            className="parish-input"
                                        />
                                    </div>
                                    <div>
                                        <label className="parish-label">Contact Number</label>
                                        <input
                                            type="tel"
                                            inputMode="numeric"
                                            maxLength={11}
                                            value={contactNumber}
                                            onChange={(e) => setContactNumber(sanitizeDigits(e.target.value, 11))}
                                            placeholder="09171234567"
                                            className="parish-input font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="parish-label">Pastoral Zone</label>
                                        <select
                                            value={zone}
                                            onChange={(e) => {
                                                const z = e.target.value as ZoneType;
                                                setZone(z);
                                                setGkk(PARISH_ZONES_AND_GKKS[z][0]);
                                            }}
                                            className="parish-select"
                                        >
                                            {(['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5'] as ZoneType[]).map((z) => (
                                                <option key={z} value={z}>{z}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="parish-label">GKK Chapel</label>
                                        <select
                                            value={gkk}
                                            onChange={(e) => setGkk(e.target.value)}
                                            className="parish-select"
                                        >
                                            {PARISH_ZONES_AND_GKKS[zone].map((g) => (
                                                <option key={g} value={g}>{g}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="parish-label">Complete Address</label>
                                        <input
                                            type="text"
                                            value={address}
                                            onChange={(e) => setAddress(e.target.value)}
                                            placeholder="Purok, Street, Barangay, Digos City"
                                            className="parish-input"
                                        />
                                    </div>
                                </div>
                                {!editingHousehold && (
                                    <div>
                                        <label className="parish-label">Link Family Members (Optional)</label>
                                        <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                            {parishioners.map((p) => (
                                                <label key={p.id} className="flex items-center gap-2 rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5 text-xs cursor-pointer hover:border-slate-300">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedMemberIds.includes(p.id)}
                                                        onChange={(e) => {
                                                            setSelectedMemberIds((prev) =>
                                                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                                                            );
                                                        }}
                                                    />
                                                    <span className="font-medium text-slate-800 truncate">{p.name}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                <div>
                                    <label className="parish-label">Notes</label>
                                    <textarea
                                        rows={2}
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        placeholder="Optional household notes..."
                                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:outline-none focus:ring-4 focus:ring-[#15284b]/10"
                                    />
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
                                <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#15284b] text-xs font-semibold text-white hover:bg-[#1d396a] disabled:opacity-50 cursor-pointer shadow-xs">
                                    {saving ? 'Saving...' : editingHousehold ? 'Save Changes' : 'Save Household'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Add Member to Household Modal */}
            {addingToHousehold && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="font-bold text-slate-900 text-base font-serif">
                                Add Member to {addingToHousehold.family_name}
                            </h3>
                            <button onClick={() => setAddingToHousehold(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                                <X className="size-5" />
                            </button>
                        </div>
                        <form onSubmit={handleAddMember} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Select Registered Parishioner *</label>
                                <select
                                    required
                                    value={memberToAdd}
                                    onChange={(e) => setMemberToAdd(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                                >
                                    <option value="">-- Choose Parishioner --</option>
                                    {parishioners.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} ({p.memberId}) {p.householdName ? `[Current: ${p.householdName}]` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Relationship / Role in Family</label>
                                <select
                                    value={memberRole}
                                    onChange={(e) => setMemberRole(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                                >
                                    {['Head of Family', 'Spouse', 'Child', 'Parent', 'Sibling', 'Relative', 'Member'].map((r) => (
                                        <option key={r} value={r}>{r}</option>
                                    ))}
                                </select>
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={setAsRep} onChange={(e) => setSetAsRep(e.target.checked)} />
                                <span className="font-semibold text-slate-700">Set as Household Representative</span>
                            </label>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setAddingToHousehold(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer">
                                    {saving ? 'Adding...' : 'Link Member'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
