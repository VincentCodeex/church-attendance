import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import {
    Eye,
    EyeOff,
    Shield,
    ShieldAlert,
    Users,
    Lock,
    CheckCircle2,
    Loader2,
    Megaphone,
} from 'lucide-react';
import { ParishCrest } from '@/components/parish/parish-crest';
import { loadParishState, saveParishState, ParishState } from '@/lib/parish-store';
import { apiLogin } from '@/lib/parish-api';
import { AdminUser } from '@/types/parish';
import { LiturgicalAtmosphere } from '@/components/parish/liturgical-decorations';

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
    const [loadingText, setLoadingText] = useState('Verifying Credentials...');
    const [progress, setProgress] = useState(0);
    const userInteracted = React.useRef(false);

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
        setProgress(40);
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

            {/* CLEAN MINIMALIST SPLIT LAYOUT */}
            <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#0f2242] overflow-x-hidden relative font-sans">
                {/* LEFT BRANDING PANEL */}
                <div className="w-full lg:w-[52%] relative overflow-hidden bg-[#15284b] text-white flex flex-col justify-between p-6 sm:p-10 lg:p-12 z-10">
                    {/* Top Row: Official Diocesan Header */}
                    <div className="relative z-10 flex items-center justify-between pb-4 border-b border-white/10">
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
                                <img
                                    src="/images/diocese-digos-crest.png"
                                    alt="Diocese of Digos Coat of Arms"
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[11px] tracking-wider uppercase text-slate-300 truncate">
                                    Diocese of Digos
                                </span>
                                <span className="block text-sm font-bold text-white font-serif truncate">
                                    Our Lady of Fatima Parish
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Centered Dignified Parish Crest */}
                    <div className="relative z-10 my-auto py-8 w-full flex flex-col items-center text-center max-w-md mx-auto space-y-5">
                        <div className="p-4 rounded-full bg-[#0f203d] border border-amber-400/40 shadow-lg">
                            <ParishCrest size={150} />
                        </div>
                        <div className="space-y-1.5">
                            <h1 className="font-serif text-xl sm:text-2xl font-bold text-white">
                                Our Lady of Fatima Parish
                            </h1>
                            <p className="text-xs text-slate-300">
                                Parish Management &amp; Attendance System
                            </p>
                        </div>
                    </div>

                    <div className="relative z-10 text-center lg:text-left text-[11px] text-slate-400">
                        Digos City, Davao del Sur
                    </div>
                </div>

                {/* RIGHT PANEL: Clean Minimalist Sign In Form */}
                <div className="w-full lg:w-[48%] bg-white flex flex-col justify-between p-6 sm:p-10 md:p-14 relative z-20">
                    <div className="max-w-sm w-full mx-auto my-auto space-y-6">
                        <div className="space-y-1">
                            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight font-serif">
                                Sign in
                            </h2>
                            <p className="text-xs text-slate-500">
                                Enter your email or username and 4-digit PIN.
                            </p>
                        </div>

                        {/* Security Notification Banner (Access Denied / Session Expired) */}
                        {activeNotice && !errorMessage && (
                            <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-900 flex items-start gap-3 shadow-xs animate-in fade-in">
                                <ShieldAlert className="size-5 text-amber-600 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                    <span className="font-bold text-amber-950 block text-[11px] tracking-wider uppercase">Security Notice</span>
                                    <p className="text-amber-800 leading-relaxed font-medium">{activeNotice}</p>
                                </div>
                            </div>
                        )}

                        {/* Error Notification Alert */}
                        {errorMessage && (
                            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-700 flex items-start gap-2.5 animate-in fade-in shadow-2xs">
                                <span className="font-bold text-rose-800 shrink-0">Notice:</span>
                                <span>{errorMessage}</span>
                            </div>
                        )}

                        {/* Credentials Form */}
                        <form onSubmit={handleLogin} className="space-y-5" autoComplete="off">
                            {/* Username or Parish Email */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                                    Username or Parish Email
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                        <Users className="size-4.5" />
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
                                        placeholder="Enter your username or parish email"
                                        autoComplete="off"
                                        data-1p-ignore="true"
                                        data-lpignore="true"
                                        data-form-type="other"
                                        disabled={loading}
                                        style={{
                                            color: '#000000',
                                            WebkitTextFillColor: '#000000',
                                            backgroundColor: '#ffffff',
                                            opacity: 1,
                                        }}
                                        className="w-full h-12 rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm sm:text-base text-black placeholder:text-slate-400 focus:border-[#15284b] focus:outline-hidden focus:ring-4 focus:ring-[#15284b]/10 transition-all font-medium shadow-xs disabled:bg-slate-50 disabled:cursor-not-allowed"
                                    />
                                </div>
                            </div>

                            {/* Password or 4-Digit PIN */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                                        4-Digit PIN / Password
                                    </label>
                                    <span className="text-[11px] text-slate-400 font-medium">
                                        4-digit numerical code
                                    </span>
                                </div>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                        <Lock className="size-4.5" />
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
                                        placeholder="Enter your 4-digit PIN or password"
                                        autoComplete="new-password"
                                        data-1p-ignore="true"
                                        data-lpignore="true"
                                        data-form-type="other"
                                        disabled={loading}
                                        style={{
                                            color: '#000000',
                                            WebkitTextFillColor: '#000000',
                                            backgroundColor: '#ffffff',
                                            opacity: 1,
                                        }}
                                        className="w-full h-12 rounded-xl border border-slate-300 bg-white pl-11 pr-12 text-sm sm:text-base font-mono text-black placeholder:text-slate-400 focus:border-[#15284b] focus:outline-hidden focus:ring-4 focus:ring-[#15284b]/10 transition-all font-medium shadow-xs disabled:bg-slate-50 disabled:cursor-not-allowed"
                                    />
                                    <button
                                        type="button"
                                        disabled={loading}
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                                    </button>
                                </div>
                            </div>

                            {/* Session Persistence */}
                            <div className="pt-0.5">
                                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={rememberSession}
                                        disabled={loading}
                                        onChange={(e) => setRememberSession(e.target.checked)}
                                        className="size-4 rounded-md border-slate-300 text-[#15284b] focus:ring-[#15284b]/30 cursor-pointer"
                                    />
                                    <span className="text-xs sm:text-sm text-slate-600 font-medium hover:text-slate-900 transition-colors">
                                        Keep session active
                                    </span>
                                </label>
                            </div>

                            {/* Main Submit Button with Integrated Loading State */}
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full h-12 sm:h-13 rounded-xl bg-gradient-to-r from-[#0b2654] via-[#153a7a] to-[#0b2654] hover:from-[#081e42] hover:to-[#113166] text-sm sm:text-base font-bold text-white shadow-md hover:shadow-lg shadow-[#15284b]/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="size-4.5 animate-spin text-amber-300" />
                                        <span>Logging in...</span>
                                    </>
                                ) : (
                                    <>
                                        <Shield className="size-4.5 text-amber-300" />
                                        <span>Login</span>
                                    </>
                                )}
                            </button>
                        </form>

                        {/* Public Visitor Announcements & Mass Schedules Access */}
                        <div className="pt-4 border-t border-slate-100">
                            <a
                                href="/announcements"
                                className="w-full flex items-center justify-between rounded-2xl border border-amber-200/80 bg-amber-50/70 hover:bg-amber-100/70 px-4 py-3 text-left transition-all group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-xl bg-[#15284b] text-amber-300 flex items-center justify-center shrink-0">
                                        <Megaphone className="size-4" />
                                    </div>
                                    <div>
                                        <div className="text-xs font-extrabold text-slate-900">
                                            Public Parish Bulletin &amp; Mass Schedules
                                        </div>
                                        <div className="text-[11px] text-slate-600">
                                            View announcements &amp; upcoming Masses — no login required
                                        </div>
                                    </div>
                                </div>
                                <span className="text-xs font-bold text-[#15284b] group-hover:translate-x-0.5 transition-transform">
                                    Open &rarr;
                                </span>
                            </a>
                        </div>
                    </div>

                    {/* Right Panel Footer Status */}
                    <div className="pt-6 border-t border-slate-100 flex items-center justify-center text-xs text-slate-400 font-medium">
                        <span className="text-xs text-slate-400">
                            Diocese of Digos &bull; Davao del Sur
                        </span>
                    </div>
                </div>
            </div>

            {/* ========================================================================= */}
            {/* UNIQUE PARISH AUTHENTICATION LOADING PROCESS OVERLAY                     */}
            {/* ========================================================================= */}
            {loading && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06142e]/75 backdrop-blur-md transition-all duration-300 animate-in fade-in">
                    <div className="relative w-full max-w-sm mx-4 overflow-hidden rounded-3xl bg-gradient-to-b from-[#0c224a] to-[#071530] border border-amber-400/40 p-7 text-center text-white shadow-2xl ring-1 ring-white/10 animate-in zoom-in-95 duration-200">
                        {/* Ambient Celestial Glow */}
                        <div className="pointer-events-none absolute -top-16 -left-16 size-48 rounded-full bg-sky-500/20 blur-2xl" />
                        <div className="pointer-events-none absolute -bottom-16 -right-16 size-48 rounded-full bg-amber-400/20 blur-2xl" />

                        {/* Sacred Crest with Radiant Spinning Halo */}
                        <div className="relative mx-auto mb-5 inline-flex items-center justify-center">
                            {/* Rotating celestial dashed halo */}
                            <div className="absolute -inset-3 rounded-full border-2 border-dashed border-amber-400/40 animate-[spin_8s_linear_infinite]" />
                            {/* Outer glowing halo */}
                            <div className="absolute -inset-2 rounded-full bg-gradient-to-r from-amber-400/30 via-sky-400/30 to-amber-400/30 blur-md animate-pulse" />
                            {/* Crest container */}
                            <div className="relative size-20 rounded-full bg-[#081a38] border-2 border-amber-400/60 p-1.5 shadow-xl ring-4 ring-white/10">
                                <ParishCrest size={68} />
                            </div>
                            {/* Status beacon dot */}
                            <div className="absolute bottom-0 right-0 size-6 rounded-full bg-emerald-500 border-2 border-[#0c224a] flex items-center justify-center text-white shadow-sm">
                                {progress >= 100 ? (
                                    <CheckCircle2 className="size-3.5 text-white" />
                                ) : (
                                    <span className="size-2 rounded-full bg-white animate-ping" />
                                )}
                            </div>
                        </div>

                        {/* Title & Diocese Header */}
                        <div className="mb-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-widest text-amber-300 font-serif">
                            Diocese of Digos &bull; Region XI
                        </div>
                        <h3 className="text-lg font-bold text-white tracking-tight font-serif mb-1">
                            Sanctuary Verification
                        </h3>

                        {/* Dynamic Step Text */}
                        <p className="text-xs text-sky-200 min-h-[2.5rem] flex items-center justify-center font-medium px-2 transition-all">
                            {loadingText}
                        </p>

                        {/* Liturgical Golden Shimmer Progress Bar */}
                        <div className="mt-4 space-y-2">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-black/50 border border-white/10 p-0.5">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-amber-400 transition-all duration-300 ease-out relative overflow-hidden shadow-xs"
                                    style={{ width: `${progress}%` }}
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-parish-shimmer -skew-x-12" />
                                </div>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                                <span className="flex items-center gap-1 text-slate-300">
                                    <Lock className="size-2.5 text-amber-300" />
                                    Encrypted Sacristy Channel
                                </span>
                                <span className="font-semibold text-amber-300">{progress}%</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

