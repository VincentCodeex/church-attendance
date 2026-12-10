import React, { useState } from 'react';
import {
    Calendar,
    CheckCircle2,
    Clock,
    Languages,
    Music,
    Plus,
    Radio,
    Shield,
    UserCheck,
    Users,
    X,
    History,
    CheckCheck,
    RotateCcw,
    Trash2,
    Sparkles,
    AlertCircle,
    Info,
    Printer,
    Sliders,
} from 'lucide-react';
import {
    AttendanceRecord,
    LITURGICAL_MINISTRY_GUIDELINES,
    MassCelebration,
    MinistryType,
    Parishioner,
} from '@/types/parish';
import { isMassConcluded } from '@/lib/parish-store';

interface MassRosterProps {
    masses: MassCelebration[];
    parishioners: Parishioner[];
    attendances: AttendanceRecord[];
    onUpdateMass: (updated: MassCelebration) => void;
    onAddMass: (newMass: MassCelebration) => void;
    onCompleteMass?: (massId: string) => void;
    onReopenMass?: (massId: string) => void;
    onDeleteMass?: (massId: string) => void;
    isParishioner?: boolean;
    linkedParishionerId?: string;
    canScheduleMass?: boolean;
    canCompleteMass?: boolean;
    canReopenMass?: boolean;
    canDeleteMass?: boolean;
    canUpdateMassAssignments?: boolean;
}

export const MassRoster: React.FC<MassRosterProps> = ({
    masses,
    parishioners,
    attendances,
    onUpdateMass,
    onAddMass,
    onCompleteMass,
    onReopenMass,
    onDeleteMass,
    isParishioner = false,
    linkedParishionerId,
    canScheduleMass = true,
    canCompleteMass = true,
    canReopenMass = true,
    canDeleteMass = true,
    canUpdateMassAssignments = true,
}) => {
    const [viewTab, setViewTab] = useState<'upcoming' | 'history'>('upcoming');
    const [filterMyAssignmentsOnly, setFilterMyAssignmentsOnly] = useState<boolean>(isParishioner);
    const [selectedMassId, setSelectedMassId] = useState<string>('');
    const [selectedHistoryMassId, setSelectedHistoryMassId] = useState<string>('');
    const [showNewMassModal, setShowNewMassModal] = useState(false);
    const [assigningSlot, setAssigningSlot] = useState<{ massId: string; ministry: MinistryType } | null>(null);

    // Periodic real-time clock tick every 5 seconds to re-evaluate schedules against current laptop/system time
    const [, setTimeTick] = useState(Date.now());
    React.useEffect(() => {
        const interval = setInterval(() => {
            setTimeTick(Date.now());
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    // New Mass Form State
    const [massName, setMassName] = useState('');
    const [massSeason, setMassSeason] = useState('24th Sunday in Ordinary Time (Year B)');
    const [massDate, setMassDate] = useState('2026-09-20');
    const [massTime, setMassTime] = useState('06:00 AM');
    const [massPresider, setMassPresider] = useState("Fr. Hermes 'Larry' Sabud, SM");
    const [massLanguage, setMassLanguage] = useState<MassCelebration['language']>('Cebuano');
    const [massTypeBadge, setMassTypeBadge] = useState<MassCelebration['typeBadge']>('SUNDAY MASS');

    // Customizable Ministry Slot Requirements (Default to official liturgical standards)
    const [customSlotCounts, setCustomSlotCounts] = useState<Record<string, number>>({
        'Altar Server': 5,
        'Choir': 12,
        'Lector & Commentator': 3,
        'LML': 6,
        'Lourdes': 6,
        'Usher': 3,
        'Sound & Media AV': 2,
        'SocCom': 2,
        'Pianist & Organist': 2,
    });

    const handleApplyPresetToActiveMass = (isHighMass: boolean) => {
        if (!selectedMass || isParishioner) return;
        const lmlCount = isHighMass ? 12 : 6;
        const lourdesCount = isHighMass ? 8 : 6;
        const usherCount = isHighMass ? 6 : 3;

        let hasLml = false;
        let hasLourdes = false;
        let hasUsher = false;

        const updatedSlots = selectedMass.slots.map((s) => {
            if (s.ministry === 'LML' || s.ministry === 'Extraordinary Minister of Holy Communion') {
                hasLml = true;
                return { ...s, ministry: 'LML' as MinistryType, requiredCount: lmlCount };
            }
            if (s.ministry === 'Lourdes' || s.ministry === 'Extraordinary Minister (Lourdes)') {
                hasLourdes = true;
                return { ...s, ministry: 'Lourdes' as MinistryType, requiredCount: lourdesCount };
            }
            if (s.ministry === 'Usher') {
                hasUsher = true;
                return { ...s, requiredCount: usherCount };
            }
            return s;
        });

        if (!hasLml) {
            updatedSlots.push({ ministry: 'LML', requiredCount: lmlCount, assignedMemberIds: [] });
        }
        if (!hasLourdes) {
            updatedSlots.push({ ministry: 'Lourdes', requiredCount: lourdesCount, assignedMemberIds: [] });
        }
        if (!hasUsher) {
            updatedSlots.push({ ministry: 'Usher', requiredCount: usherCount, assignedMemberIds: [] });
        }

        onUpdateMass({ ...selectedMass, slots: updatedSlots });
    };

    const handleAdjustActiveSlotCount = (ministry: string, delta: number) => {
        if (!selectedMass || isParishioner) return;
        const updatedSlots = selectedMass.slots.map((s) => {
            if (s.ministry === ministry || (ministry === 'Lourdes' && s.ministry === 'Extraordinary Minister (Lourdes)')) {
                return { ...s, requiredCount: Math.max(1, s.requiredCount + delta) };
            }
            return s;
        });
        onUpdateMass({ ...selectedMass, slots: updatedSlots });
    };

    const upcomingMasses = masses.filter((m) => !m.isCompleted && !isMassConcluded(m));
    const completedMasses = masses.filter((m) => m.isCompleted || isMassConcluded(m));

    const displayedUpcomingMasses = (filterMyAssignmentsOnly && linkedParishionerId)
        ? upcomingMasses.filter((m) => m.slots.some((s) => s.assignedMemberIds.includes(linkedParishionerId)))
        : upcomingMasses;

    // Active selected upcoming mass
    const selectedMass =
        displayedUpcomingMasses.find((m) => m.id === selectedMassId) || displayedUpcomingMasses[0] || null;

    // Active selected history mass
    const selectedHistoryMass =
        completedMasses.find((m) => m.id === selectedHistoryMassId) || completedMasses[0] || null;

    const getMinistryColor = (ministry: string) => {
        switch (ministry) {
            case 'Altar Server':
                return { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', dot: 'bg-red-500', badge: 'bg-red-100 text-red-800' };
            case 'Choir':
                return { text: 'text-purple-700', bg: 'bg-purple-50', border: 'border-purple-200', dot: 'bg-purple-500', badge: 'bg-purple-100 text-purple-800' };
            case 'Lector & Commentator':
                return { text: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', dot: 'bg-blue-500', badge: 'bg-blue-100 text-blue-800' };
            case 'LML':
            case 'Extraordinary Minister of Holy Communion':
                return { text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', dot: 'bg-amber-500', badge: 'bg-amber-100 text-amber-800' };
            case 'Lourdes':
            case 'Extraordinary Minister (Lourdes)':
                return { text: 'text-sky-700', bg: 'bg-sky-50', border: 'border-sky-200', dot: 'bg-sky-500', badge: 'bg-sky-100 text-sky-800' };
            case 'Usher':
                return { text: 'text-teal-700', bg: 'bg-teal-50', border: 'border-teal-200', dot: 'bg-teal-500', badge: 'bg-teal-100 text-teal-800' };
            case 'Sound & Media AV':
                return { text: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-200', dot: 'bg-orange-500', badge: 'bg-orange-100 text-orange-800' };
            case 'SocCom':
                return { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-800' };
            case 'Pianist & Organist':
                return { text: 'text-stone-700', bg: 'bg-stone-50', border: 'border-stone-200', dot: 'bg-stone-500', badge: 'bg-stone-100 text-stone-800' };
            default:
                return { text: 'text-slate-700', bg: 'bg-slate-50', border: 'border-slate-200', dot: 'bg-slate-500', badge: 'bg-slate-100 text-slate-800' };
        }
    };

    const handleCreateMass = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = massName.trim();
        const trimmedPresider = massPresider.trim();
        const timeRegex = /^\d{1,2}:\d{2}(\s?(AM|PM))?$/i;
        if (!trimmedName || trimmedName.length < 3) {
            alert('Please enter a Mass title of at least 3 characters.');
            return;
        }
        if (!massDate) {
            alert('Please select a valid Mass date.');
            return;
        }
        if (!timeRegex.test(massTime.trim())) {
            alert('Mass time must use HH:MM or HH:MM AM/PM format.');
            return;
        }
        if (trimmedPresider && !/^[\p{L}\s.\-',]+$/u.test(trimmedPresider)) {
            alert('Presider name contains invalid characters.');
            return;
        }
        const newMass: MassCelebration = {
            id: `mass-${Date.now()}`,
            name: trimmedName,
            season: massSeason.trim(),
            date: massDate,
            time: massTime.trim(),
            presider: trimmedPresider || "Fr. Hermes 'Larry' Sabud, SM",
            language: massLanguage,
            typeBadge: massTypeBadge,
            isCompleted: false,
            slots: [
                { ministry: 'Altar Server', requiredCount: customSlotCounts['Altar Server'] || 5, assignedMemberIds: [] },
                { ministry: 'Choir', requiredCount: customSlotCounts['Choir'] || 12, assignedMemberIds: [] },
                { ministry: 'Lector & Commentator', requiredCount: customSlotCounts['Lector & Commentator'] || 3, assignedMemberIds: [] },
                { ministry: 'LML', requiredCount: customSlotCounts['LML'] || 6, assignedMemberIds: [] },
                { ministry: 'Lourdes', requiredCount: customSlotCounts['Lourdes'] || 6, assignedMemberIds: [] },
                { ministry: 'Usher', requiredCount: customSlotCounts['Usher'] || 3, assignedMemberIds: [] },
                { ministry: 'Sound & Media AV', requiredCount: customSlotCounts['Sound & Media AV'] || 2, assignedMemberIds: [] },
                { ministry: 'SocCom', requiredCount: customSlotCounts['SocCom'] || 2, assignedMemberIds: [] },
                { ministry: 'Pianist & Organist', requiredCount: customSlotCounts['Pianist & Organist'] || 2, assignedMemberIds: [] },
            ],
        };
        onAddMass(newMass);
        setSelectedMassId(newMass.id);
        setShowNewMassModal(false);
        setMassName('');
    };

    const handleToggleAssignMember = (parishionerId: string) => {
        if (!assigningSlot) return;
        const mass = masses.find((m) => m.id === assigningSlot.massId);
        if (!mass) return;

        const updatedSlots = mass.slots.map((s) => {
            if (s.ministry === assigningSlot.ministry) {
                const exists = s.assignedMemberIds.includes(parishionerId);
                const assigned = exists
                    ? s.assignedMemberIds.filter((id) => id !== parishionerId)
                    : [...s.assignedMemberIds, parishionerId];
                return { ...s, assignedMemberIds: assigned };
            }
            return s;
        });
        onUpdateMass({ ...mass, slots: updatedSlots });
    };

    const handleCompleteMassAction = (mass: MassCelebration) => {
        if (confirm(`Mark "${mass.name}" as completed?\n\nThis mass will move to Mass History with the verified record of all ministers who served.`)) {
            if (onCompleteMass) {
                onCompleteMass(mass.id);
            } else {
                onUpdateMass({
                    ...mass,
                    isCompleted: true,
                    completedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
                });
            }
        }
    };

    const handleReopenMassAction = (mass: MassCelebration) => {
        if (confirm(`Reopen "${mass.name}" back to upcoming active schedules?`)) {
            if (onReopenMass) {
                onReopenMass(mass.id);
            } else {
                onUpdateMass({
                    ...mass,
                    isCompleted: false,
                    completedAt: undefined,
                });
            }
        }
    };

    const handleDeleteMassAction = (mass: MassCelebration) => {
        if (confirm(`Are you sure you want to delete "${mass.name}"? This action cannot be undone.`)) {
            if (onDeleteMass) {
                onDeleteMass(mass.id);
            }
        }
    };

    return (
        <div className="space-y-6">
            {/* Header & View Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 font-serif tracking-tight">
                        Mass Schedules
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {upcomingMasses.length} upcoming &bull; {completedMasses.length} completed
                    </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                    {/* View Tabs */}
                    <div className="inline-flex rounded-xl bg-slate-200/80 p-1 text-xs font-bold max-w-full overflow-x-auto">
                        <button
                            type="button"
                            onClick={() => setViewTab('upcoming')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                                viewTab === 'upcoming'
                                    ? 'bg-white text-[#15284b] shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Calendar className="size-3.5" />
                            <span>Upcoming Schedules</span>
                            <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] font-mono font-bold text-slate-700">
                                {upcomingMasses.length}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setViewTab('history')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                                viewTab === 'history'
                                    ? 'bg-white text-[#15284b] shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <History className="size-3.5" />
                            <span>Mass History</span>
                            <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] font-mono font-bold text-slate-700">
                                {completedMasses.length}
                            </span>
                        </button>
                    </div>

                    {/* Parishioner Assigned Toggle or Admin Schedule New Mass CTA */}
                    {isParishioner ? (
                        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                            <button
                                type="button"
                                onClick={() => setFilterMyAssignmentsOnly(true)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    filterMyAssignmentsOnly
                                        ? 'bg-amber-400 text-slate-950 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                My Assigned Masses
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterMyAssignmentsOnly(false)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    !filterMyAssignmentsOnly
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                All Schedules
                            </button>
                        </div>
                    ) : canScheduleMass ? (
                        <button
                            type="button"
                            onClick={() => setShowNewMassModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d396a] shadow-sm transition-all cursor-pointer"
                        >
                            <Plus className="size-4 text-amber-300" />
                            <span>Schedule New Mass</span>
                        </button>
                    ) : null}
                </div>
            </div>

            {/* ========================================================================= */}
            {/* VIEW 1: UPCOMING SCHEDULES                                                */}
            {/* ========================================================================= */}
            {viewTab === 'upcoming' && (
                <>
                    {displayedUpcomingMasses.length === 0 ? (
                        /* EMPTY STATE WHEN NO SCHEDULES EXIST */
                        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
                            <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-4 border border-amber-200 shadow-inner">
                                <Calendar className="size-8" />
                            </div>
                            <h3 className="text-lg font-bold text-slate-900 font-serif">
                                {isParishioner && filterMyAssignmentsOnly
                                    ? "No Upcoming Assigned Mass Duties"
                                    : "No Active or Upcoming Mass Schedules"}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1.5">
                                {isParishioner && filterMyAssignmentsOnly
                                    ? "You are not currently assigned to serve in upcoming mass celebrations. Click below to view all upcoming parish celebrations."
                                    : "All scheduled liturgies have concluded and been moved to Mass History, or no upcoming celebrations have been scheduled yet."}
                            </p>
                            <div className="mt-6 flex items-center justify-center gap-3">
                                {isParishioner ? (
                                    filterMyAssignmentsOnly && (
                                        <button
                                            type="button"
                                            onClick={() => setFilterMyAssignmentsOnly(false)}
                                            className="inline-flex items-center gap-2 rounded-xl bg-[#15284b] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1d396a] shadow-md transition-all cursor-pointer"
                                        >
                                            <span>View All Parish Masses</span>
                                        </button>
                                    )
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setShowNewMassModal(true)}
                                        className="inline-flex items-center gap-2 rounded-xl bg-[#15284b] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1d396a] shadow-md transition-all cursor-pointer"
                                    >
                                        <Plus className="size-4 text-amber-300" />
                                        <span>Schedule New Mass Now</span>
                                    </button>
                                )}
                                {completedMasses.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setViewTab('history')}
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                                    >
                                        <History className="size-4 text-slate-500" />
                                        <span>Review Past Masses ({completedMasses.length})</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {/* Mass Selection Carousel */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                {displayedUpcomingMasses.map((m) => {
                                    const isSelected = m.id === selectedMass?.id;
                                    const isMyDuty = linkedParishionerId && m.slots.some((s) => s.assignedMemberIds.includes(linkedParishionerId));
                                    const totalRequired = m.slots.reduce((acc, s) => acc + s.requiredCount, 0);
                                    const totalAssigned = m.slots.reduce((acc, s) => acc + s.assignedMemberIds.length, 0);
                                    const percentAssigned = totalRequired > 0 ? Math.round((totalAssigned / totalRequired) * 100) : 0;

                                    return (
                                        <div
                                            key={m.id}
                                            onClick={() => setSelectedMassId(m.id)}
                                            className={`cursor-pointer rounded-2xl p-4 border transition-all relative overflow-hidden ${
                                                isSelected
                                                    ? 'border-[#15284b] bg-white ring-2 ring-[#15284b]/20 shadow-md'
                                                    : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[9px] font-extrabold text-amber-900 uppercase">
                                                    {m.typeBadge}
                                                </span>
                                                <span className="text-[10px] font-mono text-slate-500 font-bold flex items-center gap-1">
                                                    <Clock className="size-3 text-slate-400" />
                                                    {m.time}
                                                </span>
                                            </div>

                                            <h3 className="font-bold text-sm text-slate-900 line-clamp-1 mb-1 font-serif">
                                                {m.name}
                                            </h3>

                                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                                <Languages className="size-3 text-slate-400" />
                                                <span>{m.language}</span>
                                            </div>

                                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                                                <span className="text-slate-500">Roster Capacity:</span>
                                                <span className={`font-bold font-mono ${percentAssigned >= 100 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                                    {totalAssigned}/{totalRequired} ({percentAssigned}%)
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Selected Mass Roster Details */}
                            {selectedMass && (
                                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-6">
                                    {/* Mass Banner */}
                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="rounded-md bg-[#15284b] text-white px-2 py-0.5 text-[10px] font-black uppercase">
                                                    {selectedMass.typeBadge}
                                                </span>
                                                <h3 className="text-lg font-black text-slate-900 font-serif">
                                                    {selectedMass.name}
                                                </h3>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-1">
                                                {selectedMass.season} &bull; Presider: <strong>{selectedMass.presider}</strong>
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2.5 flex-wrap text-xs">
                                            <div className="bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                                                <div className="text-[10px] text-slate-400 font-bold uppercase">Date &amp; Time</div>
                                                <div className="font-bold text-slate-800 font-mono">{selectedMass.date} &bull; {selectedMass.time}</div>
                                            </div>

                                            {/* Quick Preset Buttons (Normal Mass: LML 6, Lourdes 6, Usher 3 / High Mass: LML 12, Lourdes 8, Usher 6) */}
                                            {!isParishioner && (
                                                <div className="flex items-center gap-1.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200 shadow-2xs">
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase px-1">Preset:</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApplyPresetToActiveMass(false)}
                                                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-2xs transition-all cursor-pointer"
                                                        title="Normal Mass: LML 6, Lourdes 6, Usher 3"
                                                    >
                                                        Normal Mass
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApplyPresetToActiveMass(true)}
                                                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 shadow-2xs transition-all cursor-pointer"
                                                        title="High Mass: LML 12, Lourdes 8, Usher 6"
                                                    >
                                                        High Mass
                                                    </button>
                                                </div>
                                            )}

                                            {/* Admin Actions: Mark Mass as Done & Delete Mass */}
                                            {!isParishioner && (
                                                <>
                                                    {canCompleteMass && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCompleteMassAction(selectedMass)}
                                                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold shadow-xs transition-all cursor-pointer"
                                                            title="Mark this Mass celebration as finished and move to history"
                                                        >
                                                            <CheckCheck className="size-4" />
                                                            <span>Mark Mass Done</span>
                                                        </button>
                                                    )}

                                                    {canDeleteMass && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteMassAction(selectedMass)}
                                                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                                            title="Delete this mass schedule"
                                                        >
                                                            <Trash2 className="size-4" />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {/* Ministry Slots Grid (Showing new liturgical requirements) */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {selectedMass.slots.map((slot) => {
                                            const colors = getMinistryColor(slot.ministry);
                                            const assignedMembers = parishioners.filter((p) => slot.assignedMemberIds.includes(p.id));
                                            const checkedInCount = assignedMembers.filter((m) =>
                                                attendances.some((a) => a.parishionerId === m.id && a.massId === selectedMass.id)
                                            ).length;
                                            const guideline = LITURGICAL_MINISTRY_GUIDELINES[slot.ministry];

                                            return (
                                                <div
                                                    key={slot.ministry}
                                                    className={`rounded-2xl border p-4 flex flex-col justify-between transition-all ${colors.bg} ${colors.border}`}
                                                >
                                                    <div>
                                                        {/* Slot Header */}
                                                        <div className="flex items-start justify-between gap-2 mb-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className={`size-2 rounded-full ${colors.dot}`} />
                                                                <h4 className={`font-bold text-xs ${colors.text} flex items-center flex-wrap gap-1`}>
                                                                    <span>{slot.ministry === 'Extraordinary Minister (Lourdes)' ? 'Lourdes' : slot.ministry}</span>
                                                                </h4>
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-800 shadow-2xs">
                                                                    Req: {slot.requiredCount}
                                                                </span>
                                                                {!isParishioner && (
                                                                    <div className="flex items-center gap-0.5">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleAdjustActiveSlotCount(slot.ministry, -1)}
                                                                            className="size-5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center font-bold text-xs cursor-pointer"
                                                                            title="Decrease required count"
                                                                        >
                                                                            -
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleAdjustActiveSlotCount(slot.ministry, 1)}
                                                                            className="size-5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center font-bold text-xs cursor-pointer"
                                                                            title="Increase required count"
                                                                        >
                                                                            +
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Liturgical Role Description */}
                                                        {guideline && (
                                                            <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed mb-2.5 pl-4">
                                                                {guideline.rolesDetail}
                                                            </p>
                                                        )}

                                                        {/* Assigned Names */}
                                                        <div className="space-y-1.5 mt-2 min-h-[64px]">
                                                            {assignedMembers.length === 0 ? (
                                                                <p className="text-[11px] text-slate-400 italic">
                                                                    No ministers assigned yet.
                                                                </p>
                                                            ) : (
                                                                assignedMembers.map((m) => {
                                                                    const isPresent = attendances.some(
                                                                        (a) => a.parishionerId === m.id && a.massId === selectedMass.id
                                                                    );
                                                                    return (
                                                                        <div
                                                                            key={m.id}
                                                                            className="flex items-center justify-between rounded-xl bg-white/90 border border-slate-200/80 px-2.5 py-1.5 text-xs shadow-2xs"
                                                                        >
                                                                            <span className="font-semibold text-slate-800 truncate">
                                                                                {m.name}
                                                                            </span>
                                                                            {isPresent ? (
                                                                                <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded-full">
                                                                                    <CheckCircle2 className="size-2.5" /> Present
                                                                                </span>
                                                                            ) : (
                                                                                <span className="text-[9px] font-semibold text-slate-400">
                                                                                    Pending
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Slot Footer */}
                                                    <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between">
                                                        <span className="text-[10px] text-slate-500 font-mono">
                                                            Checked-In: <strong>{checkedInCount}/{slot.requiredCount}</strong>
                                                        </span>
                                                        {isParishioner ? (
                                                            linkedParishionerId && slot.assignedMemberIds.includes(linkedParishionerId) ? (
                                                                <span className="rounded-lg bg-emerald-100 text-emerald-800 font-bold px-2 py-1 text-[10px] inline-flex items-center gap-1 border border-emerald-300 shadow-2xs">
                                                                    <CheckCircle2 className="size-3" /> Your Assignment
                                                                </span>
                                                            ) : (
                                                                <span className="text-[10px] text-slate-400 italic">
                                                                    Not Assigned
                                                                </span>
                                                            )
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setAssigningSlot({ massId: selectedMass.id, ministry: slot.ministry })}
                                                                className="rounded-lg bg-white border border-slate-300 hover:border-slate-400 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                                                            >
                                                                Manage Assigned
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}

            {/* ========================================================================= */}
            {/* VIEW 2: MASS HISTORY & COMPLETED SERVICES                                 */}
            {/* ========================================================================= */}
            {viewTab === 'history' && (
                <>
                    {completedMasses.length === 0 ? (
                        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-xs">
                            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
                                <History className="size-7" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 font-serif">
                                No Completed Masses in History Yet
                            </h3>
                            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                                When a Mass celebration is marked as done, it will automatically move here with full records of who served in each ministry.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                            {/* Completed Masses List (Left 4 cols) */}
                            <div className="lg:col-span-4 space-y-3">
                                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                                    <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                                        Completed Masses ({completedMasses.length})
                                    </span>
                                </div>

                                <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                                    {completedMasses.map((m) => {
                                        const isSelected = m.id === selectedHistoryMass?.id;
                                        const massAttCount = attendances.filter((a) => a.massId === m.id).length;

                                        return (
                                            <div
                                                key={m.id}
                                                onClick={() => setSelectedHistoryMassId(m.id)}
                                                className={`cursor-pointer rounded-2xl p-4 border transition-all ${
                                                    isSelected
                                                        ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20 shadow-sm'
                                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                                                    <span className="font-mono font-semibold">{m.date} &bull; {m.time}</span>
                                                    <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.2 font-bold uppercase">
                                                        Finished
                                                    </span>
                                                </div>
                                                <h4 className="font-bold text-sm text-slate-900 font-serif line-clamp-1">
                                                    {m.name}
                                                </h4>
                                                <p className="text-[11px] text-slate-500 mt-0.5">
                                                    Presider: {m.presider}
                                                </p>
                                                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                                                    <span className="text-slate-500">Ministers Served:</span>
                                                    <span className="font-mono font-bold text-emerald-700">
                                                        {massAttCount} verified
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Selected Completed Mass Details: WHO SERVED (Right 8 cols) */}
                            <div className="lg:col-span-8">
                                {selectedHistoryMass ? (
                                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-6">
                                        {/* History Banner */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="rounded-md bg-emerald-700 text-white px-2 py-0.5 text-[10px] font-bold uppercase">
                                                        Completed Mass
                                                    </span>
                                                    <h3 className="text-lg font-black text-slate-900 font-serif">
                                                        {selectedHistoryMass.name}
                                                    </h3>
                                                </div>
                                                <p className="text-xs text-slate-500 mt-1">
                                                    {selectedHistoryMass.season} &bull; Presided by <strong>{selectedHistoryMass.presider}</strong>
                                                </p>
                                                <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                    Celebrated on {selectedHistoryMass.date} at {selectedHistoryMass.time}
                                                </p>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                {/* Re-open to Upcoming Action */}
                                                {canReopenMass && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleReopenMassAction(selectedHistoryMass)}
                                                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
                                                        title="Re-open this mass to upcoming active schedules"
                                                    >
                                                        <RotateCcw className="size-3.5 text-slate-500" />
                                                        <span>Re-open to Upcoming</span>
                                                    </button>
                                                )}
                                                {canDeleteMass && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteMassAction(selectedHistoryMass)}
                                                        className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                                        title="Delete this mass"
                                                    >
                                                        <Trash2 className="size-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* WHO SERVED SECTION */}
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between">
                                                <h4 className="font-extrabold text-sm text-slate-900 font-serif flex items-center gap-2">
                                                    <UserCheck className="size-4 text-emerald-600" />
                                                    <span>Who Served in this Mass (Verified Ministry Log)</span>
                                                </h4>
                                                <span className="text-xs font-mono text-slate-500 font-bold">
                                                    {attendances.filter((a) => a.massId === selectedHistoryMass.id).length} Checked-In Ministers
                                                </span>
                                            </div>

                                            {/* Ministry Breakdown */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                                {selectedHistoryMass.slots.map((slot) => {
                                                    const colors = getMinistryColor(slot.ministry);
                                                    const assignedMembers = parishioners.filter((p) => slot.assignedMemberIds.includes(p.id));
                                                    const attendedForThisSlot = attendances.filter(
                                                        (a) => a.massId === selectedHistoryMass.id && a.status !== 'Absent' && (
                                                            a.ministry === slot.ministry ||
                                                            (slot.ministry === 'Lourdes' && a.ministry === 'Extraordinary Minister (Lourdes)') ||
                                                            (slot.ministry === 'LML' && a.ministry === 'Extraordinary Minister of Holy Communion')
                                                        )
                                                    );
                                                    const absentForThisSlot = attendances.filter(
                                                        (a) => a.massId === selectedHistoryMass.id && a.status === 'Absent' && (
                                                            a.ministry === slot.ministry ||
                                                            (slot.ministry === 'Lourdes' && a.ministry === 'Extraordinary Minister (Lourdes)') ||
                                                            (slot.ministry === 'LML' && a.ministry === 'Extraordinary Minister of Holy Communion')
                                                        )
                                                    );

                                                    return (
                                                        <div
                                                            key={slot.ministry}
                                                            className={`rounded-xl border p-3.5 ${colors.bg} ${colors.border}`}
                                                        >
                                                            <div className="flex items-center justify-between mb-2">
                                                                <span className={`text-xs font-bold ${colors.text} flex items-center gap-1.5`}>
                                                                    <span className={`size-2 rounded-full ${colors.dot}`} />
                                                                    {slot.ministry === 'Extraordinary Minister (Lourdes)' ? 'Lourdes' : slot.ministry}
                                                                </span>
                                                                <div className="flex items-center gap-1.5">
                                                                    <span className="text-[10px] font-mono font-bold text-slate-600">
                                                                        Served: {attendedForThisSlot.length}/{slot.requiredCount}
                                                                    </span>
                                                                    {absentForThisSlot.length > 0 && (
                                                                        <span className="text-[10px] font-mono font-bold text-rose-700 bg-rose-100 border border-rose-300 px-1.5 py-0.2 rounded-md">
                                                                            {absentForThisSlot.length} Absent
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                                                {attendedForThisSlot.length === 0 && absentForThisSlot.length === 0 ? (
                                                                    <p className="text-[11px] text-slate-400 italic">
                                                                        No recorded minister check-ins for this slot.
                                                                    </p>
                                                                ) : (
                                                                    <>
                                                                        {attendedForThisSlot.map((att) => (
                                                                            <div
                                                                                key={att.id}
                                                                                className="flex items-center justify-between rounded-lg bg-white/95 border border-slate-200/80 px-2 py-1 text-xs shadow-2xs"
                                                                            >
                                                                                <div>
                                                                                    <span className="font-bold text-slate-900">
                                                                                        {att.parishionerName}
                                                                                    </span>
                                                                                    <span className="text-[10px] text-slate-400 ml-1.5">
                                                                                        ({att.zone})
                                                                                    </span>
                                                                                </div>
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <span className="text-[10px] font-mono text-slate-500">
                                                                                        {att.checkInTime}
                                                                                    </span>
                                                                                    <span
                                                                                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                                                                                            att.status === 'On-Time'
                                                                                                ? 'bg-emerald-100 text-emerald-800'
                                                                                                : att.status === 'Grace Period'
                                                                                                ? 'bg-amber-100 text-amber-800'
                                                                                                : 'bg-rose-100 text-rose-800'
                                                                                        }`}
                                                                                    >
                                                                                        {att.status}
                                                                                    </span>
                                                                                </div>
                                                                            </div>
                                                                        ))}

                                                                        {absentForThisSlot.map((att) => (
                                                                            <div
                                                                                key={att.id}
                                                                                className="flex items-center justify-between rounded-lg bg-rose-50/80 border border-rose-200/90 px-2 py-1 text-xs shadow-2xs"
                                                                            >
                                                                                <div>
                                                                                    <span className="font-bold text-rose-950">
                                                                                        {att.parishionerName}
                                                                                    </span>
                                                                                    <span className="text-[10px] text-rose-600/80 ml-1.5">
                                                                                        ({att.zone})
                                                                                    </span>
                                                                                </div>
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-rose-200 text-rose-900 border border-rose-300">
                                                                                        Absent
                                                                                    </span>
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-400 text-xs">
                                        Select a completed mass from the left to view service records.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* ========================================================================= */}
            {/* MODAL: SCHEDULE NEW MASS WITH CUSTOMIZABLE SLOTS                          */}
            {/* ========================================================================= */}
            {showNewMassModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-xl rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-black text-lg text-slate-900 font-serif">
                                    Schedule New Mass Celebration
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Configure celebration details &amp; set required ministers per liturgical standards
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowNewMassModal(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="size-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateMass} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                    Mass Celebration Name
                                </label>
                                <input
                                    type="text"
                                    value={massName}
                                    onChange={(e) => setMassName(e.target.value)}
                                    placeholder="e.g. Sunday Solemn High Mass (Misa Mayor)"
                                    required
                                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-[#15284b] focus:outline-hidden"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Liturgical Season
                                    </label>
                                    <input
                                        type="text"
                                        value={massSeason}
                                        onChange={(e) => setMassSeason(e.target.value)}
                                        placeholder="e.g. 24th Sunday in Ordinary Time"
                                        required
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-[#15284b] focus:outline-hidden"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Presiding Priest
                                    </label>
                                    <input
                                        type="text"
                                        value={massPresider}
                                        onChange={(e) => setMassPresider(e.target.value)}
                                        required
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-[#15284b] focus:outline-hidden"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Date
                                    </label>
                                    <input
                                        type="date"
                                        value={massDate}
                                        onChange={(e) => setMassDate(e.target.value)}
                                        required
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-[#15284b] focus:outline-hidden"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Time
                                    </label>
                                    <input
                                        type="text"
                                        value={massTime}
                                        onChange={(e) => setMassTime(e.target.value)}
                                        placeholder="e.g. 08:30 AM"
                                        required
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-[#15284b] focus:outline-hidden"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Type Badge
                                    </label>
                                    <select
                                        value={massTypeBadge}
                                        onChange={(e) => setMassTypeBadge(e.target.value as MassCelebration['typeBadge'])}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-[#15284b] focus:outline-hidden"
                                    >
                                        <option value="SUNDAY MASS">SUNDAY MASS</option>
                                        <option value="ANTICIPATED MASS">ANTICIPATED MASS</option>
                                        <option value="YOUTH MASS">YOUTH MASS</option>
                                        <option value="FEAST MASS">FEAST MASS</option>
                                    </select>
                                </div>
                            </div>

                            {/* CUSTOMIZABLE MINISTRY REQUIRED COUNTS SECTION */}
                            <div className="pt-3 border-t border-slate-100">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                        <Sliders className="size-3.5 text-amber-600" />
                                        Required Ministers per Liturgical Ministry
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCustomSlotCounts((prev) => ({
                                                    ...prev,
                                                    'LML': 6,
                                                    'Lourdes': 6,
                                                    'Usher': 3,
                                                }))
                                            }
                                            className="px-2 py-0.5 text-[10px] font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                            title="Normal Mass (LML 6, Lourdes 6, Usher 3)"
                                        >
                                            Normal Mass
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCustomSlotCounts((prev) => ({
                                                    ...prev,
                                                    'LML': 12,
                                                    'Lourdes': 8,
                                                    'Usher': 6,
                                                }))
                                            }
                                            className="px-2 py-0.5 text-[10px] font-bold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer"
                                            title="High Mass (LML 12, Lourdes 8, Usher 6)"
                                        >
                                            High Mass
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    {Object.entries(customSlotCounts).map(([ministry, count]) => {
                                        const guideline = LITURGICAL_MINISTRY_GUIDELINES[ministry];
                                        return (
                                            <div key={ministry} className="flex items-center justify-between text-xs">
                                                <div>
                                                    <span className="font-bold text-slate-800">{ministry}</span>
                                                    {guideline && (
                                                        <span className="text-[10px] text-slate-400 block">
                                                            {guideline.description} &bull; {guideline.rolesDetail.substring(0, 48)}...
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setCustomSlotCounts((prev) => ({
                                                                ...prev,
                                                                [ministry]: Math.max(1, (prev[ministry] || 1) - 1),
                                                            }))
                                                        }
                                                        className="size-7 rounded-lg bg-white border border-slate-300 flex items-center justify-center font-bold text-slate-700 hover:bg-slate-100"
                                                    >
                                                        -
                                                    </button>
                                                    <span className="w-8 text-center font-mono font-bold text-sm text-slate-900">
                                                        {count}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setCustomSlotCounts((prev) => ({
                                                                ...prev,
                                                                [ministry]: (prev[ministry] || 1) + 1,
                                                            }))
                                                        }
                                                        className="size-7 rounded-lg bg-white border border-slate-300 flex items-center justify-center font-bold text-slate-700 hover:bg-slate-100"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowNewMassModal(false)}
                                    className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="rounded-xl bg-[#15284b] px-5 py-2 text-xs font-bold text-white hover:bg-[#1d396a] shadow-sm"
                                >
                                    Schedule Mass Celebration
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: MANAGE ASSIGNED PARISHIONERS                                       */}
            {/* ========================================================================= */}
            {assigningSlot && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
                            <div>
                                <h3 className="font-bold text-slate-900 text-sm">
                                    Assign Ministers: {assigningSlot.ministry === 'Extraordinary Minister (Lourdes)' ? 'Lourdes' : assigningSlot.ministry}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                    Select parishioners from this ministry to serve for this Mass
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAssigningSlot(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                            {(() => {
                                const eligibleParishioners = parishioners.filter(
                                    (p) =>
                                        p.ministry === assigningSlot.ministry ||
                                        (assigningSlot.ministry === 'Lourdes' && (p.ministry === 'Lourdes' || p.ministry === 'Extraordinary Minister (Lourdes)')) ||
                                        (assigningSlot.ministry === 'LML' && (p.ministry === 'LML' || p.ministry === 'Extraordinary Minister of Holy Communion'))
                                );
                                const mass = masses.find((m) => m.id === assigningSlot.massId);
                                const slot = mass?.slots.find((s) => s.ministry === assigningSlot.ministry);
                                const assignedIds = slot?.assignedMemberIds || [];

                                if (eligibleParishioners.length === 0) {
                                    return (
                                        <div className="text-center py-6 text-xs text-slate-400">
                                            No registered parishioners found under <strong>{assigningSlot.ministry === 'Extraordinary Minister (Lourdes)' ? 'Lourdes' : assigningSlot.ministry}</strong>.<br />
                                            Go to the Parishioners Directory to register members for this ministry.
                                        </div>
                                    );
                                }

                                return eligibleParishioners.map((p) => {
                                    const isAssigned = assignedIds.includes(p.id);
                                    return (
                                        <div
                                            key={p.id}
                                            onClick={() => handleToggleAssignMember(p.id)}
                                            className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                                                isAssigned
                                                    ? 'border-[#15284b] bg-indigo-50/50 shadow-2xs'
                                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                            }`}
                                        >
                                            <div>
                                                <div className="font-bold text-xs text-slate-900">{p.name}</div>
                                                <div className="text-[10px] text-slate-500">
                                                    {p.memberId} &bull; {p.zone} &bull; {p.gkk}
                                                </div>
                                            </div>

                                            <span
                                                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                                                    isAssigned
                                                        ? 'bg-[#15284b] text-white'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                {isAssigned ? 'Assigned ✓' : 'Assign'}
                                            </span>
                                        </div>
                                    );
                                });
                            })()}
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex justify-end shrink-0">
                            <button
                                type="button"
                                onClick={() => setAssigningSlot(null)}
                                className="rounded-xl bg-[#15284b] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d396a]"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MassRoster;
