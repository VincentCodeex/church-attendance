import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileText, Plus, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { SacramentalRecordItem } from '@/types/parish';
import { apiCreateSacrament, apiDeleteSacrament, apiGetSacraments, apiVerifySacrament } from '@/lib/parish-api';

interface SacramentalRecordsPanelProps {
    parishionerId: string;
    canManage: boolean;
}

const SACRAMENT_TYPES: SacramentalRecordItem['sacrament_type'][] = [
    'Baptism',
    'First Communion',
    'Confirmation',
    'Marriage',
];

export const SacramentalRecordsPanel: React.FC<SacramentalRecordsPanelProps> = ({
    parishionerId,
    canManage,
}) => {
    const [records, setRecords] = useState<SacramentalRecordItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showAdd, setShowAdd] = useState(false);

    // Add Form state
    const [sacramentType, setSacramentType] = useState<SacramentalRecordItem['sacrament_type']>('Baptism');
    const [sacramentDate, setSacramentDate] = useState('');
    const [churchParish, setChurchParish] = useState('Our Lady of Fatima Parish');
    const [certificateNumber, setCertificateNumber] = useState('');
    const [notes, setNotes] = useState('');
    const [docFile, setDocFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);

    const loadRecords = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiGetSacraments(parishionerId);
            setRecords(res.records || []);
        } catch (err: any) {
            setError(err?.message || 'Unable to load sacramental records.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadRecords();
    }, [parishionerId]);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        try {
            const fd = new FormData();
            fd.append('sacrament_type', sacramentType);
            if (sacramentDate) fd.append('sacrament_date', sacramentDate);
            if (churchParish.trim()) fd.append('church_parish', churchParish.trim());
            if (certificateNumber.trim()) fd.append('certificate_number', certificateNumber.trim());
            if (notes.trim()) fd.append('notes', notes.trim());
            if (docFile) fd.append('document', docFile);

            await apiCreateSacrament(parishionerId, fd);
            setShowAdd(false);
            setSacramentDate('');
            setCertificateNumber('');
            setNotes('');
            setDocFile(null);
            await loadRecords();
        } catch (err: any) {
            setError(err?.message || 'Failed to add sacramental record.');
        } finally {
            setSaving(false);
        }
    };

    const handleVerify = async (id: number, status: 'verified' | 'rejected') => {
        try {
            await apiVerifySacrament(id, status);
            await loadRecords();
        } catch (err: any) {
            setError(err?.message || 'Failed to update status.');
        }
    };

    const handleDelete = async (id: number, type: string) => {
        if (!confirm(`Delete this ${type} record?`)) return;
        try {
            await apiDeleteSacrament(id);
            await loadRecords();
        } catch (err: any) {
            setError(err?.message || 'Failed to delete record.');
        }
    };

    return (
        <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                    Sacramental Records
                </span>
                {canManage && (
                    <button
                        type="button"
                        onClick={() => setShowAdd((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#15284b] hover:bg-[#1d396a] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                        <Plus className="size-3" />
                        <span>{showAdd ? 'Cancel' : 'Add Record'}</span>
                    </button>
                )}
            </div>

            {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 font-medium">
                    {error}
                </div>
            )}

            {showAdd && canManage && (
                <form onSubmit={handleAdd} className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label className="block font-bold text-slate-700 mb-1">Sacrament *</label>
                            <select
                                value={sacramentType}
                                onChange={(e) => setSacramentType(e.target.value as SacramentalRecordItem['sacrament_type'])}
                                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900"
                            >
                                {SACRAMENT_TYPES.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block font-bold text-slate-700 mb-1">Date</label>
                            <input
                                type="date"
                                max={new Date().toISOString().split('T')[0]}
                                value={sacramentDate}
                                onChange={(e) => setSacramentDate(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label className="block font-bold text-slate-700 mb-1">Church / Parish</label>
                            <input
                                type="text"
                                value={churchParish}
                                onChange={(e) => setChurchParish(e.target.value)}
                                placeholder="Our Lady of Fatima Parish"
                                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900"
                            />
                        </div>
                        <div>
                            <label className="block font-bold text-slate-700 mb-1">Certificate / Registry No.</label>
                            <input
                                type="text"
                                value={certificateNumber}
                                onChange={(e) => setCertificateNumber(e.target.value)}
                                placeholder="Book / Page / Entry No."
                                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block font-bold text-slate-700 mb-1">Supporting Document (PDF / Image)</label>
                        <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                            className="w-full rounded-lg border border-slate-300 bg-white p-1.5 text-[11px] text-slate-700"
                        />
                    </div>
                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={saving}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                        >
                            {saving ? 'Saving...' : 'Save Sacrament'}
                        </button>
                    </div>
                </form>
            )}

            {loading ? (
                <div className="text-[11px] text-slate-400 py-2">Loading sacramental records...</div>
            ) : records.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] text-slate-500">
                    No sacramental records on file.
                </div>
            ) : (
                <div className="space-y-2">
                    {records.map((r) => (
                        <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900">{r.sacrament_type}</span>
                                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                        r.verification_status === 'verified'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : r.verification_status === 'rejected'
                                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                                            : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}>
                                        {r.verification_status === 'verified' ? (
                                            <ShieldCheck className="size-3" />
                                        ) : r.verification_status === 'rejected' ? (
                                            <XCircle className="size-3" />
                                        ) : (
                                            <Clock className="size-3" />
                                        )}
                                        <span className="capitalize">{r.verification_status}</span>
                                    </span>
                                </div>

                                <div className="flex items-center gap-1">
                                    {r.has_document && (
                                        <a
                                            href={`/api/parish/sacraments/${r.id}/document`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                                        >
                                            <FileText className="size-3" />
                                            <span>Document</span>
                                        </a>
                                    )}
                                    {canManage && r.verification_status !== 'verified' && (
                                        <button
                                            type="button"
                                            onClick={() => handleVerify(r.id, 'verified')}
                                            title="Mark Verified"
                                            className="p-1 rounded-md border border-emerald-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                        >
                                            <CheckCircle2 className="size-3.5" />
                                        </button>
                                    )}
                                    {canManage && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(r.id, r.sacrament_type)}
                                            title="Delete Record"
                                            className="p-1 rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                        >
                                            <Trash2 className="size-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                                {r.sacrament_date && <span>Date: <strong>{r.sacrament_date}</strong></span>}
                                {r.church_parish && <span>Parish: <strong>{r.church_parish}</strong></span>}
                                {r.certificate_number && <span>Cert #: <strong className="font-mono">{r.certificate_number}</strong></span>}
                            </div>

                            {r.verified_by_name && r.verified_at && (
                                <div className="text-[10px] text-emerald-700">
                                    Verified by {r.verified_by_name} on {r.verified_at}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
