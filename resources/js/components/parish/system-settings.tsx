import React, { useState } from 'react';
import {
    Settings,
    Save,
    Church,
    Clock,
    Mail,
    Phone,
    Shield,
    CheckCircle2,
    AlertCircle,
    ChevronRight,
    Sparkles,
} from 'lucide-react';
import { ParishSystemSettings, LiturgicalSeason } from '@/types/parish';
import { apiSaveSettings } from '@/lib/parish-api';
import { ParishState } from '@/lib/parish-store';
import { isNotBlank, isValidEmail } from '@/lib/validation';

interface SystemSettingsProps {
    settings?: ParishSystemSettings;
    state: ParishState;
    onStateChange: (newState: ParishState) => void;
    canManageSettings: boolean;
}

export const SystemSettings: React.FC<SystemSettingsProps> = ({
    settings,
    state,
    onStateChange,
    canManageSettings,
}) => {
    const [parishName, setParishName] = useState(settings?.parishName || 'Our Lady of Fatima Parish');
    const [diocese, setDiocese] = useState(settings?.diocese || 'Diocese of Digos');
    const [season, setSeason] = useState<LiturgicalSeason>(
        (settings?.liturgicalSeason as LiturgicalSeason) || state.liturgicalSeason || 'Ordinary Time'
    );
    const [gracePeriod, setGracePeriod] = useState(settings?.gracePeriodMinutes ?? 15);
    const [lateThreshold, setLateThreshold] = useState(settings?.lateThresholdMinutes ?? 30);
    const [contactEmail, setContactEmail] = useState(settings?.contactEmail || 'fatimaparish.digos@gmail.com');
    const [contactPhone, setContactPhone] = useState(settings?.contactPhone || '(082) 553-2419');

    const [isSaving, setIsSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canManageSettings) {
            setFeedback({ type: 'error', message: 'You do not have permission to manage settings.' });
            return;
        }
        if (!isNotBlank(parishName) || parishName.trim().length < 3) {
            setFeedback({ type: 'error', message: 'Parish Name must be at least 3 characters.' });
            return;
        }
        if (!isNotBlank(diocese) || diocese.trim().length < 3) {
            setFeedback({ type: 'error', message: 'Diocese name must be at least 3 characters.' });
            return;
        }
        const gp = Number(gracePeriod);
        const lt = Number(lateThreshold);
        if (!Number.isInteger(gp) || gp < 0 || gp > 120) {
            setFeedback({ type: 'error', message: 'Grace period must be a whole number between 0 and 120 minutes.' });
            return;
        }
        if (!Number.isInteger(lt) || lt < 1 || lt > 240) {
            setFeedback({ type: 'error', message: 'Late threshold must be a whole number between 1 and 240 minutes.' });
            return;
        }
        if (!isValidEmail(contactEmail)) {
            setFeedback({ type: 'error', message: 'Please enter a valid contact email address.' });
            return;
        }

        setIsSaving(true);
        setFeedback(null);
        try {
            const res = await apiSaveSettings({
                parishName: parishName.trim(),
                diocese: diocese.trim(),
                liturgicalSeason: season,
                gracePeriodMinutes: gp,
                lateThresholdMinutes: lt,
                contactEmail: contactEmail.trim().toLowerCase(),
                contactPhone: contactPhone.trim(),
            });
            if (res.state) {
                onStateChange(res.state);
            }
            setFeedback({ type: 'success', message: 'Parish configuration saved successfully!' });
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: (err as Error).message || 'Failed to save settings.' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-5">
            {/* Header */}
            <div>
                <h2 className="text-lg font-bold text-slate-900 font-serif">
                    Settings
                </h2>
                <p className="text-xs text-slate-500">
                    Parish information, liturgical season, and attendance thresholds
                </p>
            </div>

            {feedback && (
                <div
                    className={`flex items-center gap-2 p-3.5 rounded-2xl text-xs border ${
                        feedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                >
                    {feedback.type === 'success' ? (
                        <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                    ) : (
                        <AlertCircle className="size-4 shrink-0 text-rose-600" />
                    )}
                    <span>{feedback.message}</span>
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* General Parish Identity */}
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                        <Church className="size-5 text-indigo-600" />
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Parish Identity &amp; Jurisdiction</h3>
                            <p className="text-[11px] text-slate-500">Official parish credentials displayed across ID passes and bulletin headers</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Parish Name
                            </label>
                            <input
                                type="text"
                                value={parishName}
                                onChange={(e) => setParishName(e.target.value)}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Diocese Jurisdiction
                            </label>
                            <input
                                type="text"
                                value={diocese}
                                onChange={(e) => setDiocese(e.target.value)}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                            />
                        </div>
                    </div>
                </div>

                {/* Liturgical Season & Attendance Rules */}
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                        <Clock className="size-5 text-amber-600" />
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Liturgy &amp; Attendance Timing Rules</h3>
                            <p className="text-[11px] text-slate-500">Punctuality criteria and real-time status thresholds for Mass check-in</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Current Liturgical Season
                            </label>
                            <select
                                value={season}
                                onChange={(e) => setSeason(e.target.value as LiturgicalSeason)}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 disabled:opacity-60 cursor-pointer"
                            >
                                <option value="Ordinary Time">Ordinary Time (Green)</option>
                                <option value="Advent">Advent (Purple)</option>
                                <option value="Christmas">Christmas (White / Gold)</option>
                                <option value="Lent">Lent (Purple)</option>
                                <option value="Holy Week">Holy Week (Red / Purple)</option>
                                <option value="Easter">Easter (White / Gold)</option>
                                <option value="Pentecost">Pentecost (Red)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Grace Period Threshold (minutes)
                            </label>
                            <input
                                type="number"
                                min={0}
                                max={60}
                                value={gracePeriod}
                                onChange={(e) => setGracePeriod(Number(e.target.value))}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
                            />
                            <span className="text-[10px] text-slate-400 mt-0.5 block">
                                Minutes after start considered &quot;Grace Period&quot;
                            </span>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Late Status Threshold (minutes)
                            </label>
                            <input
                                type="number"
                                min={5}
                                max={120}
                                value={lateThreshold}
                                onChange={(e) => setLateThreshold(Number(e.target.value))}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
                            />
                            <span className="text-[10px] text-slate-400 mt-0.5 block">
                                Beyond this time check-ins are tagged Late
                            </span>
                        </div>
                    </div>
                </div>

                {/* Contact Information */}
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                        <Mail className="size-5 text-emerald-600" />
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Parish Communications</h3>
                            <p className="text-[11px] text-slate-500">Contact details embedded in bulletins and notifications</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Official Email Address
                            </label>
                            <input
                                type="email"
                                value={contactEmail}
                                onChange={(e) => setContactEmail(e.target.value)}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Parish Office Phone
                            </label>
                            <input
                                type="text"
                                value={contactPhone}
                                onChange={(e) => setContactPhone(e.target.value)}
                                disabled={!canManageSettings}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                            />
                        </div>
                    </div>
                </div>

                {/* Save Button */}
                {canManageSettings && (
                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-50"
                        >
                            <Save className="size-4" />
                            <span>{isSaving ? 'Saving Configuration...' : 'Save Settings'}</span>
                        </button>
                    </div>
                )}
            </form>
        </div>
    );
};
