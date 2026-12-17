import React, { useState, useEffect } from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    Filter,
    MapPin,
    Search,
    ShieldCheck,
    Trash2,
    UserCheck,
    Users,
    Volume2,
    Edit3,
    UserX,
    X,
} from 'lucide-react';
import { playSanctuaryChime, isMassConcluded } from '@/lib/parish-store';
import { apiCheckInByQr } from '@/lib/parish-api';
import { AttendanceRecord, LiturgicalSeason, MassCelebration, Parishioner } from '@/types/parish';
import { LiturgicalHeaderDecorations } from '@/components/parish/liturgical-decorations';

interface RealtimeKioskProps {
    masses: MassCelebration[];
    activeMassId: string;
    setActiveMassId: (id: string) => void;
    parishioners: Parishioner[];
    attendances: AttendanceRecord[];
    onCheckIn: (record: Omit<AttendanceRecord, 'id'>) => void;
    onDeleteAttendance: (id: string) => void;
    onUpdateAttendance?: (id: string, updates: Partial<AttendanceRecord>) => void;
    onExcuseAttendance?: (parishionerId: string, massId: string, reason?: string) => void;
    onStateRefresh?: (newState: any) => void;
    liturgicalSeason?: LiturgicalSeason;
    isParishioner?: boolean;
    linkedParishionerId?: string;
    canCheckIn?: boolean;
    canDeleteAttendance?: boolean;
    canEditAttendance?: boolean;
    canExcuseAttendance?: boolean;
    gracePeriodMinutes?: number;
    lateThresholdMinutes?: number;
}

export const RealtimeKiosk: React.FC<RealtimeKioskProps> = ({
    masses,
    activeMassId,
    setActiveMassId,
    parishioners,
    attendances,
    onCheckIn,
    onDeleteAttendance,
    onUpdateAttendance,
    onExcuseAttendance,
    onStateRefresh,
    liturgicalSeason,
    isParishioner = false,
    linkedParishionerId,
    canCheckIn = true,
    canDeleteAttendance = true,
    canEditAttendance = false,
    canExcuseAttendance = false,
    gracePeriodMinutes = 15,
    lateThresholdMinutes = 30,
}) => {
    const [pinInput, setPinInput] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [lastCheckIn, setLastCheckIn] = useState<AttendanceRecord | null>(null);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [filterStatus, setFilterStatus] = useState<'All' | 'On-Time' | 'Grace Period' | 'Late' | 'Excused' | 'Absent'>('All');
    const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
    const [editStatus, setEditStatus] = useState<AttendanceRecord['status']>('On-Time');
    const [excusingMember, setExcusingMember] = useState<Parishioner | null>(null);
    const [excuseReason, setExcuseReason] = useState('Official Leave / Medical / Family Emergency');
    const [, setTimeTick] = useState(Date.now());

    // Periodic real-time clock tick every 15 seconds to re-evaluate celebration conclusion
    useEffect(() => {
        const interval = setInterval(() => {
            setTimeTick(Date.now());
        }, 15000);
        return () => clearInterval(interval);
    }, []);

    // Only non-completed upcoming masses that haven't concluded yet in real time
    const upcomingMasses = masses
        .filter((m) => !m.isCompleted && !isMassConcluded(m))
        .sort((a, b) => new Date(`${a.date} ${a.time}`).getTime() - new Date(`${b.date} ${b.time}`).getTime());

    const availableMasses = upcomingMasses;

    const currentMass = availableMasses.find((m) => m.id === activeMassId) || availableMasses[0] || null;

    // Automatically synchronize activeMassId when current mass advances or concludes (Staff / Kiosk operators only)
    useEffect(() => {
        if (isParishioner || !canCheckIn) return;
        if (currentMass && currentMass.id !== activeMassId) {
            setActiveMassId(currentMass.id);
        } else if (!currentMass && activeMassId) {
            setActiveMassId('');
        }
    }, [currentMass?.id, activeMassId, setActiveMassId, isParishioner, canCheckIn]);

    const handleCheckInMember = (member: Parishioner, method: AttendanceRecord['method'] = 'Kiosk PIN') => {
        if (!currentMass) {
            alert('Cannot record check-in: No active Mass celebration is scheduled or currently selected. Terminal is in Standby mode.');
            return;
        }

        const alreadyCheckedIn = attendances.some(
            (a) => a.parishionerId === member.id && a.massId === currentMass.id && !['Absent', 'Excused'].includes(a.status)
        );
        if (alreadyCheckedIn) {
            alert(`${member.name} is already checked in for ${currentMass.name}.`);
            setPinInput('');
            return;
        }

        const now = new Date();
        const hours = now.getHours();
        const minutes = now.getMinutes();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        const formattedHour = hours % 12 || 12;
        const formattedTime = `${String(formattedHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${ampm}`;

        // Calculate punctuality status dynamically using System Settings (gracePeriodMinutes & lateThresholdMinutes)
        let status: AttendanceRecord['status'] = 'On-Time';
        const massStart = new Date(`${currentMass.date} ${currentMass.time}`);
        if (!Number.isNaN(massStart.getTime())) {
            const minutesAfterStart = Math.floor((now.getTime() - massStart.getTime()) / 60000);
            if (minutesAfterStart >= lateThresholdMinutes) {
                status = 'Late';
            } else if (minutesAfterStart >= gracePeriodMinutes) {
                status = 'Grace Period';
            }
        } else {
            if (minutes >= lateThresholdMinutes) {
                status = 'Late';
            } else if (minutes >= gracePeriodMinutes) {
                status = 'Grace Period';
            }
        }

        const newRecord: Omit<AttendanceRecord, 'id'> = {
            parishionerId: member.id,
            parishionerName: member.name,
            memberId: member.memberId,
            zone: member.zone,
            gkk: member.gkk || 'GKK Unassigned',
            ministry: member.ministry,
            massId: currentMass.id,
            massName: currentMass.name,
            checkInTime: formattedTime,
            date: new Date().toISOString().split('T')[0],
            status: status,
            method: method,
        };

        playSanctuaryChime();
        onCheckIn(newRecord);

        const fullRecord: AttendanceRecord = {
            ...newRecord,
            id: `att-${Date.now()}`,
        };
        setLastCheckIn(fullRecord);
        setShowSuccessModal(true);
        setPinInput('');
    };

    const handlePinSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!currentMass) {
            alert('Cannot record check-in: No active Mass celebration is scheduled. Terminal is currently in Standby mode.');
            return;
        }

        const query = pinInput.trim();
        if (!query) return;

        // Secure opaque QR attendance token check-in (e.g. FATQR-...)
        if (query.toUpperCase().startsWith('FATQR-')) {
            try {
                const res = await apiCheckInByQr(query, currentMass.id);
                if (res.state && onStateRefresh) {
                    onStateRefresh(res.state);
                }
                playSanctuaryChime();
                if (res.record) {
                    const matched = parishioners.find((p) => p.id === res.parishioner?.id);
                    setLastCheckIn({
                        id: String(res.record.id),
                        parishionerId: res.parishioner?.id || matched?.id || '',
                        parishionerName: res.parishioner?.name || matched?.name || 'Parishioner',
                        memberId: res.parishioner?.memberId || matched?.memberId || '',
                        zone: matched?.zone || 'Zone 1',
                        gkk: matched?.gkk || '',
                        ministry: (res.parishioner?.ministry || matched?.ministry || 'None') as any,
                        massId: currentMass.id,
                        massName: currentMass.name,
                        checkInTime: res.record.check_in_time || res.record.checkInTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        date: res.record.date || new Date().toISOString().split('T')[0],
                        status: (res.record.status || 'On-Time') as AttendanceRecord['status'],
                        method: 'QR Scan',
                    });
                    setShowSuccessModal(true);
                }
                setPinInput('');
            } catch (err: any) {
                alert(err?.message || 'Unable to check in with this QR code.');
            }
            return;
        }

        const found = parishioners.find(
            (p) =>
                p.pin === query ||
                p.memberId.toLowerCase() === query.toLowerCase() ||
                (p.qrToken && p.qrToken.toLowerCase() === query.toLowerCase()) ||
                p.name.toLowerCase().includes(query.toLowerCase())
        );

        if (found) {
            handleCheckInMember(found, 'Kiosk PIN');
        } else {
            alert(`No parishioner found matching PIN, ID, or QR code "${query}".`);
        }
    };

    const handleKeypadPress = (digit: string) => {
        if (!currentMass) return;
        setPinInput((prev) => prev + digit);
    };

    const handleKeypadBackspace = () => {
        if (!currentMass) return;
        setPinInput((prev) => prev.slice(0, -1));
    };

    // Parishioner-specific attendance scoping & punctuality calculation
    const myAttendances = isParishioner && linkedParishionerId
        ? attendances.filter((a) => a.parishionerId === linkedParishionerId)
        : attendances;

    const myOnTimeCount = myAttendances.filter((a) => a.status === 'On-Time').length;
    const myGraceCount = myAttendances.filter((a) => a.status === 'Grace Period').length;
    const myLateCount = myAttendances.filter((a) => a.status === 'Late').length;
    const myAbsentCount = myAttendances.filter((a) => a.status === 'Absent').length;
    const myAccountableDuties = myOnTimeCount + myGraceCount + myLateCount + myAbsentCount;
    const myPunctualityScore = myAccountableDuties > 0
        ? Math.round(((myOnTimeCount * 1.0 + myGraceCount * 0.7 + myLateCount * 0.4) / myAccountableDuties) * 100)
        : 100;

    const baseAttendances = isParishioner ? myAttendances : attendances;

    // Filtered Attendances
    const filteredAttendances = baseAttendances
        .filter((a) => (filterStatus === 'All' ? true : a.status === filterStatus))
        .filter((a) =>
            searchQuery
                ? a.parishionerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  a.memberId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (a.gkk && a.gkk.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  a.ministry.toLowerCase().includes(searchQuery.toLowerCase())
                : true
        );

    return (
        <div className="space-y-6">
            {/* Top Toolbar: Active Mass Celebration Selector & Liturgical Season Accents */}
            <div className="rounded-2xl bg-[#15284b] p-5 text-white shadow-md border border-[#1c355e] flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden">
                <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {liturgicalSeason && (
                            <div className="shrink-0">
                                <LiturgicalHeaderDecorations season={liturgicalSeason} />
                            </div>
                        )}
                    </div>
                    {isParishioner || !canCheckIn ? (
                        <>
                            <h2 className="text-xl font-bold font-serif">My Attendance</h2>
                        </>
                    ) : currentMass ? (
                        <>
                            <span className="inline-block rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase tracking-wider mb-1">
                                Active Liturgical Check-In Terminal
                            </span>
                            <h2 className="text-xl font-bold font-serif">{currentMass.name}</h2>
                            <p className="text-xs text-slate-300">
                                {currentMass.date} at {currentMass.time} &bull; Presided by {currentMass.presider} &bull; {currentMass.language}
                            </p>
                        </>
                    ) : (
                        <>
                            <span className="inline-block rounded-full bg-slate-700/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-1 border border-slate-600/50">
                                Standby
                            </span>
                            <h2 className="text-xl font-bold font-serif text-slate-200">No Active Mass Scheduled</h2>
                        </>
                    )}
                </div>

                {!isParishioner && canCheckIn && (
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 w-full md:w-auto">
                        <label className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                            Select Mass:
                        </label>
                        {availableMasses.length > 0 ? (
                            <select
                                value={currentMass?.id || ''}
                                onChange={(e) => setActiveMassId(e.target.value)}
                                className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white focus:bg-[#15284b] focus:outline-hidden max-w-full sm:max-w-xs truncate"
                            >
                                {availableMasses.map((m) => (
                                    <option key={m.id} value={m.id} className="text-slate-900 bg-white">
                                        {m.name} ({m.time})
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <select
                                disabled
                                value=""
                                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-400 opacity-70 cursor-not-allowed"
                            >
                                <option value="">No Active Mass Schedule</option>
                            </select>
                        )}

                        <button
                            type="button"
                            disabled={!currentMass}
                            onClick={() => playSanctuaryChime()}
                            title="Test Sanctuary Bell Chime"
                            className={`rounded-xl p-2 transition-colors ${
                                currentMass
                                    ? 'bg-white/10 hover:bg-white/20 text-amber-300'
                                    : 'bg-white/5 text-slate-500 cursor-not-allowed opacity-50'
                            }`}
                        >
                            <Volume2 className="size-4.5" />
                        </button>
                    </div>
                )}
            </div>

            {/* Main Interactive Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Station (5 Cols): PIN Keypad & Quick Check-In OR Parishioner Personal Ledger Panel */}
                <div className="lg:col-span-5 space-y-6">
                    {isParishioner || !canCheckIn ? (
                        /* Parishioner Personal Attendance Ledger Panel */
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="size-5 text-[#15284b]" />
                                    <h3 className="font-bold text-slate-900 text-sm">
                                        Personal Attendance Status
                                    </h3>
                                </div>
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                                    Parishioner View
                                </span>
                            </div>

                            {/* Notice on Check-in Policy */}
                            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                                Attendance is recorded by Sanctuary Ushers or Parish Staff at check-in.
                            </div>

                            {/* Parishioner's Personal Punctuality Summary */}
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                    My Punctuality Rate &amp; Stats
                                </span>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="p-3 bg-white rounded-lg border border-slate-200 text-center">
                                        <div className={`text-2xl font-black font-mono ${
                                            myPunctualityScore >= 80 ? 'text-emerald-600' : myPunctualityScore >= 60 ? 'text-amber-600' : 'text-rose-600'
                                        }`}>
                                            {myPunctualityScore}%
                                        </div>
                                        <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">
                                            Punctuality Rate
                                        </div>
                                    </div>
                                    <div className="p-3 bg-white rounded-lg border border-slate-200 text-center">
                                        <div className="text-2xl font-black font-mono text-slate-900">
                                            {myAttendances.length}
                                        </div>
                                        <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">
                                            Total Duties Logged
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-1.5 pt-1 text-xs">
                                    <div className="flex justify-between items-center text-slate-600">
                                        <span>On-Time Arrivals:</span>
                                        <span className="font-bold text-emerald-600 font-mono">{myOnTimeCount}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-slate-600">
                                        <span>Grace Period (Late Call):</span>
                                        <span className="font-bold text-amber-600 font-mono">{myGraceCount}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-slate-600">
                                        <span>Late Arrivals:</span>
                                        <span className="font-bold text-rose-600 font-mono">{myLateCount}</span>
                                    </div>
                                    {myAbsentCount > 0 && (
                                        <div className="flex justify-between items-center text-rose-700 bg-rose-50 px-2 py-1 rounded-md border border-rose-200 font-semibold">
                                            <span>Absent on Assigned Duty:</span>
                                            <span className="font-black text-rose-700 font-mono">{myAbsentCount}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : (
                        /* Admin/SuperAdmin PIN Keypad & Quick Minister Roster */
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                    <UserCheck className="size-5 text-[#15284b]" />
                                    <h3 className="font-bold text-slate-900 text-sm">
                                        Sanctuary PIN &amp; QR Check-In
                                    </h3>
                                </div>
                                {currentMass ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                        <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        Terminal Active
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                                        <span className="size-1.5 rounded-full bg-slate-400" />
                                        Terminal Standby
                                    </span>
                                )}
                            </div>

                            {!currentMass && (
                                <div className="mb-4 rounded-xl bg-amber-50/80 border border-amber-200/80 p-3 text-xs text-amber-800 flex items-start gap-2">
                                    <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        <span className="font-bold">Standby Mode:</span> No mass celebration is currently active. Check-in is paused until a new celebration is scheduled or reopened.
                                    </div>
                                </div>
                            )}

                            {/* PIN / Member ID Input & Keypad */}
                            <div className="space-y-4">
                                <form onSubmit={handlePinSubmit} className="flex gap-2">
                                    <input
                                        type="text"
                                        disabled={!currentMass}
                                        value={pinInput}
                                        onChange={(e) => setPinInput(e.target.value)}
                                        placeholder={currentMass ? "4-digit PIN, Member ID, or QR code..." : "Check-in paused (No active mass)"}
                                        style={{ color: '#000000', WebkitTextFillColor: '#000000', backgroundColor: currentMass ? '#ffffff' : '#f8fafc', opacity: 1 }}
                                        className={`flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono !text-black placeholder:!text-slate-500 focus:border-[#340299] focus:ring-2 focus:ring-[#340299]/20 transition-all font-medium ${
                                            !currentMass ? 'cursor-not-allowed bg-slate-100/80 opacity-70' : '!bg-white'
                                        }`}
                                    />
                                    <button
                                        type="submit"
                                        disabled={!currentMass}
                                        className={`rounded-xl px-5 py-2.5 text-xs font-bold transition-colors shadow-sm ${
                                            currentMass
                                                ? 'bg-[#15284b] text-white hover:bg-[#1d396a]'
                                                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                        }`}
                                    >
                                        Check In
                                    </button>
                                </form>

                                {/* Touch Keypad */}
                                <div className="grid grid-cols-3 gap-2 pt-1">
                                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'FAT-', '0', '⌫'].map((k) => (
                                        <button
                                            key={k}
                                            type="button"
                                            disabled={!currentMass}
                                            onClick={() => {
                                                if (!currentMass) return;
                                                if (k === '⌫') handleKeypadBackspace();
                                                else handleKeypadPress(k);
                                            }}
                                            className={`h-11 rounded-xl border text-sm font-bold transition-colors flex items-center justify-center font-mono shadow-2xs ${
                                                currentMass
                                                    ? 'border-slate-200 bg-slate-50/80 text-slate-800 hover:bg-slate-100 active:bg-slate-200'
                                                    : 'border-slate-150 bg-slate-100/50 text-slate-300 cursor-not-allowed'
                                            }`}
                                        >
                                            {k}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Quick Registered Roster Picker */}
                            <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                    Quick Minister Roster ({parishioners.length} Registered):
                                </span>

                                {parishioners.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic py-2">
                                        No parishioners registered yet. Go to Parishioner Directory to register members with their GKK!
                                    </p>
                                ) : (
                                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                        {parishioners.map((member) => {
                                            const isCheckedIn = currentMass
                                                ? attendances.some(
                                                      (a) => a.parishionerId === member.id && a.massId === currentMass.id
                                                  )
                                                : false;

                                            return (
                                                <div
                                                    key={member.id}
                                                    className="flex items-center justify-between p-2 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-100 transition-colors"
                                                >
                                                    <div className="min-w-0 flex-1 pr-2">
                                                        <div className="font-bold text-xs text-slate-900 truncate">
                                                            {member.name}
                                                        </div>
                                                        <div className="text-[10px] text-slate-500 truncate">
                                                            {member.ministry} &bull; {member.zone} ({member.gkk})
                                                        </div>
                                                    </div>

                                                    {isCheckedIn ? (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
                                                            <CheckCircle2 className="size-3" /> Checked-In
                                                        </span>
                                                    ) : (
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <button
                                                                type="button"
                                                                disabled={!currentMass}
                                                                onClick={() => handleCheckInMember(member, 'Admin Manual')}
                                                                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition-colors shadow-2xs ${
                                                                    currentMass
                                                                        ? 'bg-[#15284b] text-white hover:bg-[#1d396a]'
                                                                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                                                }`}
                                                            >
                                                                Manual In
                                                            </button>
                                                            {canExcuseAttendance && (
                                                                <button
                                                                    type="button"
                                                                    disabled={!currentMass}
                                                                    onClick={() => {
                                                                        setExcusingMember(member);
                                                                        setExcuseReason('Official Leave / Medical / Family Emergency');
                                                                    }}
                                                                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                                                                        currentMass
                                                                            ? 'bg-purple-100 text-purple-700 hover:bg-purple-200 border border-purple-200'
                                                                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                                                    }`}
                                                                    title="Record Excused Absence"
                                                                >
                                                                    Excuse
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Station: Real-time Attendance Feed & Audit Log (7 Cols) */}
                <div className="lg:col-span-7 space-y-6">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base">
                                    {isParishioner ? 'My Sanctuary Attendance Ledger' : 'Sanctuary Attendance Ledger'}
                                </h3>
                                <p className="text-xs text-slate-500">
                                    {filteredAttendances.length} {isParishioner ? 'personal arrival records' : 'total check-ins recorded'} &bull; Live MySQL database
                                </p>
                            </div>

                            {/* Punctuality Filter Chips */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {(['All', 'On-Time', 'Grace Period', 'Late', 'Excused', 'Absent'] as const).map((status) => (
                                    <button
                                        key={status}
                                        type="button"
                                        onClick={() => setFilterStatus(status)}
                                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                                            filterStatus === status
                                                ? 'bg-[#15284b] text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        {status}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Search in log */}
                        <div className="relative my-4">
                            <Search className="absolute left-3 top-2.5 size-3.5 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search by minister name, member ID, GKK, or ministry..."
                                style={{ color: '#000000', WebkitTextFillColor: '#000000', backgroundColor: '#ffffff', opacity: 1 }}
                                className="w-full rounded-xl border border-slate-300 !bg-white pl-9 pr-4 py-2.5 text-sm !text-black placeholder:!text-slate-500 focus:border-[#340299] focus:outline-hidden focus:ring-2 focus:ring-[#340299]/20 transition-all font-medium"
                            />
                        </div>

                        {/* Attendance Table */}
                        <div className="overflow-x-auto w-full">
                            <table className="w-full text-left text-xs min-w-[650px]">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                        <th className="py-2.5 px-3">Parishioner / Minister</th>
                                        <th className="py-2.5 px-3">Ministry &amp; Zone</th>
                                        <th className="py-2.5 px-3">GKK Community</th>
                                        <th className="py-2.5 px-3">Check-In Time</th>
                                        <th className="py-2.5 px-3">Status</th>
                                        <th className="py-2.5 px-3">Method</th>
                                        {(canEditAttendance || canDeleteAttendance) && <th className="py-2.5 px-3 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredAttendances.length === 0 ? (
                                        <tr>
                                            <td colSpan={(canEditAttendance || canDeleteAttendance) ? 7 : 6} className="py-8 text-center text-slate-400">
                                                {isParishioner ? "No personal check-in records found." : "No check-in records found. Enter a PIN or click 'Manual In' above to test attendance!"}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredAttendances.map((rec) => (
                                            <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                                                <td className="py-3 px-3">
                                                    <div className="font-bold text-slate-900">
                                                        {rec.parishionerName}
                                                    </div>
                                                    <div className="text-[10px] font-mono text-slate-400">
                                                        {rec.memberId}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <div className="font-semibold text-slate-700">
                                                        {rec.ministry}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400">
                                                        {rec.zone}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <div className="flex items-center gap-1 font-medium text-slate-700">
                                                        <MapPin className="size-3 text-amber-600 shrink-0" />
                                                        <span>{rec.gkk || 'GKK Unassigned'}</span>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <div className="inline-flex items-center gap-1 font-mono font-medium text-slate-800">
                                                        <Clock className="size-3 text-slate-400" />
                                                        {rec.checkInTime}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <span
                                                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                            rec.status === 'On-Time'
                                                                ? 'bg-emerald-100 text-emerald-800'
                                                                : rec.status === 'Grace Period'
                                                                ? 'bg-amber-100 text-amber-800'
                                                                : rec.status === 'Late'
                                                                ? 'bg-rose-100 text-rose-800'
                                                                : rec.status === 'Absent'
                                                                ? 'bg-rose-200 text-rose-900 border border-rose-300 font-black'
                                                                : 'bg-purple-100 text-purple-800 border border-purple-200'
                                                        }`}
                                                    >
                                                        {rec.status}
                                                    </span>
                                                    {rec.notes && (
                                                        <div className="text-[10px] text-slate-500 max-w-[200px] mt-0.5 truncate" title={rec.notes}>
                                                            {rec.notes}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-3">
                                                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                        {rec.method}
                                                    </span>
                                                </td>
                                                {(canEditAttendance || canDeleteAttendance) && (
                                                    <td className="py-3 px-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {canEditAttendance && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setEditingRecord(rec);
                                                                        setEditStatus(rec.status);
                                                                    }}
                                                                    className="rounded-lg p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                                                    title="Edit attendance status"
                                                                >
                                                                    <Edit3 className="size-3.5" />
                                                                </button>
                                                            )}
                                                            {canDeleteAttendance && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onDeleteAttendance(rec.id)}
                                                                    className="rounded-lg p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                                                    title="Delete entry"
                                                                >
                                                                    <Trash2 className="size-3.5" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>

            {/* Check-In Success Modal Feedback */}
            {showSuccessModal && lastCheckIn && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-sm rounded-3xl bg-white p-5 sm:p-6 text-center shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
                        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-4 ring-8 ring-emerald-50">
                            <CheckCircle2 className="size-8" />
                        </div>

                        <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800 uppercase tracking-wider mb-1">
                            Attendance Confirmed
                        </span>

                        <h3 className="text-lg font-bold text-slate-900 font-serif">
                            {lastCheckIn.parishionerName}
                        </h3>
                        <p className="text-xs font-semibold text-amber-700 mt-0.5">
                            {lastCheckIn.ministry}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                            {lastCheckIn.zone} &bull; <strong className="text-slate-700">{lastCheckIn.gkk}</strong>
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                            ID: {lastCheckIn.memberId}
                        </p>

                        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 flex items-center justify-around border border-slate-100">
                            <div>
                                <span className="block text-[10px] text-slate-400 uppercase">Check-In</span>
                                <span className="font-mono font-bold text-slate-900">{lastCheckIn.checkInTime}</span>
                            </div>
                            <div className="h-6 w-px bg-slate-200" />
                            <div>
                                <span className="block text-[10px] text-slate-400 uppercase">Status</span>
                                <span className="font-bold text-emerald-600">{lastCheckIn.status}</span>
                            </div>
                            <div className="h-6 w-px bg-slate-200" />
                            <div>
                                <span className="block text-[10px] text-slate-400 uppercase">Method</span>
                                <span className="font-bold text-slate-700">{lastCheckIn.method}</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowSuccessModal(false)}
                            className="mt-5 w-full rounded-xl bg-[#15284b] py-2.5 text-xs font-bold text-white hover:bg-[#1d396a] transition-colors"
                        >
                            Confirm &amp; Return
                        </button>
                    </div>
                </div>
            )}

            {/* Edit Attendance Record Modal (Permissions: 'edit-attendance' / 'edit attendance') */}
            {editingRecord && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-in zoom-in-95">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                            <div className="flex items-center gap-2">
                                <Edit3 className="size-5 text-[#15284b]" />
                                <h3 className="font-bold text-slate-900 text-base font-serif">
                                    Edit Attendance Record
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingRecord(null)}
                                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                            >
                                <X className="size-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                                <div className="font-bold text-slate-900 text-sm">
                                    {editingRecord.parishionerName}
                                </div>
                                <div className="text-xs text-slate-500 font-mono">
                                    {editingRecord.memberId} &bull; {editingRecord.ministry} ({editingRecord.zone})
                                </div>
                                <div className="text-xs text-amber-700 mt-1 font-semibold">
                                    Mass: {editingRecord.massName} &bull; Logged: {editingRecord.checkInTime}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                                    Attendance Status
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {(['On-Time', 'Grace Period', 'Late', 'Excused'] as const).map((st) => (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => setEditStatus(st)}
                                            className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-left ${
                                                editStatus === st
                                                    ? 'border-[#15284b] bg-[#15284b] text-white shadow-xs'
                                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            {st}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditingRecord(null)}
                                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (onUpdateAttendance) {
                                            onUpdateAttendance(editingRecord.id, { status: editStatus });
                                        }
                                        setEditingRecord(null);
                                    }}
                                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#15284b] text-white hover:bg-[#1d396a] shadow-sm"
                                >
                                    Save Status
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Mark Excused Absence Modal (Permissions: 'mark-absent-excused' / 'mark absent excused') */}
            {excusingMember && currentMass && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-in zoom-in-95">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                            <div className="flex items-center gap-2">
                                <UserX className="size-5 text-purple-700" />
                                <h3 className="font-bold text-slate-900 text-base font-serif">
                                    Record Excused Absence
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setExcusingMember(null)}
                                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                            >
                                <X className="size-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
                                <div className="font-bold text-purple-950 text-sm">
                                    {excusingMember.name}
                                </div>
                                <div className="text-xs text-purple-700 font-mono">
                                    {excusingMember.memberId} &bull; {excusingMember.ministry} ({excusingMember.zone})
                                </div>
                                <div className="text-xs text-purple-800 mt-1 font-semibold">
                                    Mass: {currentMass.name} ({currentMass.time})
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                    Reason for Official Excuse
                                </label>
                                <input
                                    type="text"
                                    value={excuseReason}
                                    onChange={(e) => setExcuseReason(e.target.value)}
                                    placeholder="e.g., Medical, Family Emergency, Official Parish Mission..."
                                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-medium text-slate-900 focus:border-purple-600 focus:outline-hidden"
                                />
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {[
                                        'Medical / Illness',
                                        'Family Emergency',
                                        'Official Leave',
                                        'Severe Weather',
                                    ].map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setExcuseReason(preset)}
                                            className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-purple-100 hover:text-purple-800 text-[10px] font-semibold text-slate-600 transition-colors"
                                        >
                                            {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <p className="text-[11px] text-slate-500">
                                Excused absences will be archived into the pastoral compliance records without penalizing the minister’s punctuality ranking.
                            </p>

                            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setExcusingMember(null)}
                                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (onExcuseAttendance) {
                                            onExcuseAttendance(excusingMember.id, currentMass.id, excuseReason);
                                        }
                                        setExcusingMember(null);
                                    }}
                                    className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-700 text-white hover:bg-purple-800 shadow-sm"
                                >
                                    Confirm Excused Absence
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
