import React, { useState } from 'react';
import { Head, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Calendar,
    CheckCircle2,
    Clock,
    Eye,
    EyeOff,
    Loader2,
    Lock,
    MailCheck,
    MapPin,
    Megaphone,
    Shield,
    ShieldAlert,
    Users,
} from 'lucide-react';
import { ParishCrest } from '@/components/parish/parish-crest';
import { loadParishState, saveParishState, ParishState } from '@/lib/parish-store';
import { apiLogin } from '@/lib/parish-api';
import { AdminUser } from '@/types/parish';

interface ParishLoginProps {
    initialData?: ParishState;
    admins?: AdminUser[];
    securityNotice?: string;
}

export default function ParishLogin({ initialData, securityNotice }: ParishLoginProps) {
    const pageProps = usePage().props as any;
    const activeNotice = securityNotice || pageProps?.flash?.security_notice;
    const [state] = useState<ParishState>(() => loadParishState(initialData));
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberSession, setRememberSession] = useState(true);
    const [errorMessage, setErrorMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const [loadingText, setLoadingText] = useState('Signing in...');
    const [progress, setProgress] = useState(0);
    const userInteracted = React.useRef(false);

    const liturgicalSeason = state?.liturgicalSeason || 'Ordinary Time';

    React.useEffect(() => {
        setIdentifier('');
        setPassword('');
        const timer = setTimeout(() => {
            if (!userInteracted.current) {
                setIdentifier('');
                setPassword('');
            }
        }, 150);
        return () => clearTimeout(timer);
    }, []);

    const executeAuthSequence = async (queryId: string, queryPin: string) => {
        setLoading(true);
        setErrorMessage('');
        setProgress(45);
        setLoadingText('Signing in...');

        try {
            const res = await apiLogin(queryId, queryPin);
            setProgress(100);
            const roleLabel =
                res.user.role === 'super_admin'
                    ? 'Super Admin'
                    : res.user.role === 'staff'
                    ? 'Staff'
                    : res.user.role === 'servant'
                    ? 'Servant'
                    : 'Parishioner';
            setLoadingText(`Signed in as ${roleLabel}`);

            if (res.state) {
                saveParishState(res.state);
            }

            window.location.href = '/dashboard';
        } catch (err: unknown) {
            setLoading(false);
            setErrorMessage((err as Error).message || 'Invalid credentials. Please try again.');
        }
    };

    const handleLogin = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setErrorMessage('');

        const query = identifier.trim();
        const pinOrPwd = password.trim();

        if (!query) {
            setErrorMessage('Enter your email address or username.');
            return;
        }

        if (!pinOrPwd) {
            setErrorMessage('Enter your 4-digit PIN or password.');
            return;
        }

        await executeAuthSequence(query, pinOrPwd);
    };

    return (
        <>
            <Head title="Sign In • Our Lady of Fatima Parish" />

            <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#0b1830] overflow-x-hidden relative font-sans">
                {/* LEFT ARCHITECTURAL SANCTUARY PANEL */}
                <div className="w-full lg:w-[54%] relative overflow-hidden bg-gradient-to-br from-[#0a162b] via-[#13294d] to-[#1b3a6e] text-white flex flex-col justify-between p-6 sm:p-10 lg:p-12 z-10">
                    {/* Subtle Cathedral Arch & Rose-Window Architectural Linework */}
                    <svg
                        aria-hidden="true"
                        viewBox="0 0 800 900"
                        fill="none"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
                    >
                        <defs>
                            <radialGradient id="sanctuaryGlow" cx="50%" cy="42%" r="55%">
                                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.14" />
                                <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.05" />
                                <stop offset="100%" stopColor="#0a162b" stopOpacity="0" />
                            </radialGradient>
                        </defs>
                        <rect width="800" height="900" fill="url(#sanctuaryGlow)" />
                        {/* Outer Gothic Pointed Arch */}
                        <path
                            d="M110 900 V430 Q110 155 400 72 Q690 155 690 430 V900"
                            stroke="rgba(251,191,36,0.16)"
                            strokeWidth="1.5"
                        />
                        {/* Inner Gothic Pointed Arch */}
                        <path
                            d="M150 900 V445 Q150 205 400 124 Q650 205 650 445 V900"
                            stroke="rgba(255,255,255,0.08)"
                            strokeWidth="1"
                        />
                        {/* Rose Window Concentric Geometry behind Crest */}
                        <circle cx="400" cy="395" r="205" stroke="rgba(251,191,36,0.11)" strokeWidth="1" />
                        <circle cx="400" cy="395" r="165" stroke="rgba(255,255,255,0.07)" strokeWidth="1" strokeDasharray="3 7" />
                        <circle cx="400" cy="395" r="126" stroke="rgba(251,191,36,0.15)" strokeWidth="1" />
                        {/* Subtle Crosshair Rays */}
                        <line x1="400" y1="160" x2="400" y2="630" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                        <line x1="170" y1="395" x2="630" y2="395" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                    </svg>

                    {/* Top Row: Diocesan Identity & Liturgical Season Pill */}
                    <div className="relative z-10 flex items-center justify-between gap-4 pb-5 border-b border-white/10">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="size-10 rounded-xl bg-white/95 p-1 flex items-center justify-center shrink-0 shadow-sm">
                                <img
                                    src="/images/diocese-digos-crest.png"
                                    alt="Diocese of Digos Coat of Arms"
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[10px] font-semibold tracking-[0.2em] uppercase text-amber-300/90 truncate">
                                    Diocese of Digos
                                </span>
                                <span className="block text-sm font-bold text-white font-serif truncate">
                                    Our Lady of Fatima Parish
                                </span>
                            </div>
                        </div>

                        <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-white/8 px-3 py-1.5 text-[11px] font-medium text-amber-200 backdrop-blur-xs shrink-0">
                            <span className="size-2 rounded-full bg-amber-400" />
                            <span>{liturgicalSeason}</span>
                        </div>
                    </div>

                    {/* Centerpiece: Parish Seal & Heritage Typography */}
                    <div className="relative z-10 my-auto py-8 lg:py-10 w-full flex flex-col items-center text-center max-w-md mx-auto space-y-6">
                        <div className="relative flex items-center justify-center">
                            <div className="rounded-full p-3.5 bg-[#0c1c38]/90 ring-1 ring-amber-300/35 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)]">
                                <div className="rounded-full p-2 border border-white/15 bg-gradient-to-b from-white/5 to-transparent">
                                    <ParishCrest size={142} />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.24em] text-amber-300/90 font-medium">
                                <span className="h-px w-6 bg-amber-300/40" />
                                <span>Cura Dei Genetrix</span>
                                <span className="h-px w-6 bg-amber-300/40" />
                            </div>
                            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-tight">
                                Our Lady of Fatima Parish
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed max-w-sm mx-auto">
                                Integrated Parish Registry, Liturgical Attendance &amp; Community Information Portal
                            </p>
                        </div>
                    </div>

                    {/* Bottom Architectural Parish Directory Strip */}
                    <div className="relative z-10 pt-5 border-t border-white/10">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-xs">
                                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold">
                                    <MapPin className="size-3" />
                                    <span>Territory</span>
                                </div>
                                <div className="text-xs font-semibold text-white mt-0.5">5 Zones &bull; 24 GKKs</div>
                                <div className="text-[11px] text-slate-400">Digos City, Davao del Sur</div>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-xs">
                                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold">
                                    <Clock className="size-3" />
                                    <span>Sunday Masses</span>
                                </div>
                                <div className="text-xs font-semibold text-white mt-0.5">6:00 AM &bull; 8:00 AM</div>
                                <div className="text-[11px] text-slate-400">4:00 PM Afternoon Mass</div>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-xs">
                                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold">
                                    <Calendar className="size-3" />
                                    <span>Parish Office</span>
                                </div>
                                <div className="text-xs font-semibold text-white mt-0.5">Tue &ndash; Sun</div>
                                <div className="text-[11px] text-slate-400">8:30 AM &ndash; 5:00 PM</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* RIGHT PANEL: Warm Stone Canvas + Elevated Sign-In Card */}
                <div className="w-full lg:w-[46%] bg-[#f6f5f1] flex flex-col justify-between p-6 sm:p-10 lg:p-12 relative z-20">
                    <div className="max-w-md w-full mx-auto my-auto space-y-5">
                        {/* Elevated Sign-In Card */}
                        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_18px_45px_-24px_rgba(15,23,42,0.18)] overflow-hidden">
                            {/* Fine Navy & Gold Top Accent Line */}
                            <div className="h-1 w-full bg-gradient-to-r from-[#15284b] via-amber-400 to-[#15284b]" />

                            <div className="p-6 sm:p-8 space-y-5">
                                <div className="space-y-1">
                                    <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-700">
                                        Parish Portal Access
                                    </div>
                                    <h2 className="text-2xl font-bold text-slate-900 tracking-tight font-serif">
                                        Sign in to your account
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        Use your parish email or username and 4-digit PIN.
                                    </p>
                                </div>

                                {/* Security Notice Banner */}
                                {activeNotice && !errorMessage && (
                                    <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 px-3.5 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                                        <ShieldAlert className="size-4 text-amber-600 shrink-0 mt-0.5" />
                                        <div>
                                            <span className="font-semibold text-amber-950 block">Security Notice</span>
                                            <p className="text-amber-800 mt-0.5">{activeNotice}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Error Alert */}
                                {errorMessage && (
                                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 text-xs text-rose-700 flex items-start gap-2.5">
                                        <ShieldAlert className="size-4 text-rose-600 shrink-0 mt-0.5" />
                                        <span className="font-medium">{errorMessage}</span>
                                    </div>
                                )}

                                {/* Credentials Form */}
                                <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
                                    <div>
                                        <label
                                            htmlFor="parish_identity_query"
                                            className="block text-xs font-semibold text-slate-700 mb-1.5"
                                        >
                                            Username or Parish Email
                                        </label>
                                        <div className="relative">
                                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                                <Users className="size-4" />
                                            </div>
                                            <input
                                                type="text"
                                                name="parish_identity_query"
                                                id="parish_identity_query"
                                                value={identifier}
                                                onChange={(e) => {
                                                    userInteracted.current = true;
                                                    setIdentifier(e.target.value);
                                                }}
                                                placeholder="name@gmail.com or username"
                                                autoComplete="off"
                                                data-1p-ignore="true"
                                                data-lpignore="true"
                                                data-form-type="other"
                                                disabled={loading}
                                                className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:outline-none focus:ring-4 focus:ring-[#15284b]/10 transition-all disabled:bg-slate-50"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label
                                                htmlFor="parish_security_pin"
                                                className="block text-xs font-semibold text-slate-700"
                                            >
                                                4-Digit PIN / Password
                                            </label>
                                            <span className="text-[11px] text-slate-400">
                                                PIN or account password
                                            </span>
                                        </div>
                                        <div className="relative">
                                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                                <Lock className="size-4" />
                                            </div>
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                name="parish_security_pin"
                                                id="parish_security_pin"
                                                value={password}
                                                onChange={(e) => {
                                                    userInteracted.current = true;
                                                    setPassword(e.target.value);
                                                }}
                                                placeholder="4-digit PIN or password"
                                                autoComplete="new-password"
                                                data-1p-ignore="true"
                                                data-lpignore="true"
                                                data-form-type="other"
                                                disabled={loading}
                                                className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-11 text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#15284b] focus:outline-none focus:ring-4 focus:ring-[#15284b]/10 transition-all disabled:bg-slate-50"
                                            />
                                            <button
                                                type="button"
                                                disabled={loading}
                                                onClick={() => setShowPassword(!showPassword)}
                                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            >
                                                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-0.5">
                                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={rememberSession}
                                                disabled={loading}
                                                onChange={(e) => setRememberSession(e.target.checked)}
                                                className="size-4 rounded border-slate-300 cursor-pointer"
                                            />
                                            <span className="text-xs text-slate-600 font-medium">
                                                Keep session active
                                            </span>
                                        </label>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={loading}
                                        className="w-full h-11 rounded-xl bg-gradient-to-r from-[#11254a] via-[#19376d] to-[#11254a] hover:from-[#0c1b36] hover:to-[#132c58] text-sm font-semibold text-white shadow-md shadow-[#15284b]/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="size-4 animate-spin text-amber-300" />
                                                <span>Signing in...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Shield className="size-4 text-amber-300" />
                                                <span>Sign In</span>
                                            </>
                                        )}
                                    </button>
                                </form>
                            </div>
                        </div>

                        {/* Public Access & Verification Quick Links */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <a
                                href="/announcements"
                                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white hover:border-amber-300 hover:shadow-xs px-4 py-3 transition-all group"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="size-9 rounded-lg bg-amber-50 text-amber-700 border border-amber-200/70 flex items-center justify-center shrink-0">
                                        <Megaphone className="size-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-xs font-semibold text-slate-900 truncate">Public Bulletin</div>
                                        <div className="text-[11px] text-slate-500 truncate">Masses &amp; notices</div>
                                    </div>
                                </div>
                                <ArrowRight className="size-4 text-slate-400 group-hover:text-[#15284b] group-hover:translate-x-0.5 transition-all shrink-0" />
                            </a>

                            <a
                                href="/parish/verify-code"
                                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs px-4 py-3 transition-all group"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="size-9 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/70 flex items-center justify-center shrink-0">
                                        <MailCheck className="size-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-xs font-semibold text-slate-900 truncate">Verify Email</div>
                                        <div className="text-[11px] text-slate-500 truncate">Enter 6-digit code</div>
                                    </div>
                                </div>
                                <ArrowRight className="size-4 text-slate-400 group-hover:text-[#15284b] group-hover:translate-x-0.5 transition-all shrink-0" />
                            </a>
                        </div>
                    </div>

                    <div className="pt-6 text-center text-[11px] text-slate-400 font-medium">
                        Our Lady of Fatima Parish &bull; Diocese of Digos &bull; Davao del Sur
                    </div>
                </div>
            </div>

            {/* Clean, Dignified Sign-In Loading Overlay */}
            {loading && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08152b]/70 backdrop-blur-sm animate-in fade-in">
                    <div className="w-full max-w-xs mx-4 rounded-2xl bg-white border border-slate-200 p-6 text-center shadow-2xl space-y-4">
                        <div className="mx-auto size-16 rounded-full bg-[#15284b] p-1.5 flex items-center justify-center shadow-md">
                            <ParishCrest size={52} />
                        </div>
                        <div className="space-y-1">
                            <div className="flex items-center justify-center gap-1.5 text-sm font-bold text-slate-900">
                                {progress >= 100 && <CheckCircle2 className="size-4 text-emerald-600" />}
                                <span>{loadingText}</span>
                            </div>
                            <p className="text-xs text-slate-500">Our Lady of Fatima Parish</p>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-[#15284b] to-amber-500 transition-all duration-300"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
