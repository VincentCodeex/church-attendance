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
    AlertTriangle,
    Calendar,
    FileText,
    X,
} from 'lucide-react';
import { ParishCrest } from '@/components/parish/parish-crest';
import { loadParishState, saveParishState, ParishState } from '@/lib/parish-store';
import { apiLogin } from '@/lib/parish-api';
import { AdminUser, PublicBulletinItem } from '@/types/parish';
import { LiturgicalAtmosphere } from '@/components/parish/liturgical-decorations';

interface ParishLoginProps {
    initialData?: ParishState;
    admins?: AdminUser[];
    securityNotice?: string;
    publicBulletins?: PublicBulletinItem[];
}

export default function ParishLogin({ initialData, securityNotice, publicBulletins }: ParishLoginProps) {
    const pageProps = usePage().props as any;
    const activeNotice = securityNotice || pageProps?.flash?.security_notice;
    const bulletins: PublicBulletinItem[] = publicBulletins || pageProps?.publicBulletins || [];
    const [readingBulletin, setReadingBulletin] = useState<PublicBulletinItem | null>(null);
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
        setProgress(25);
        setLoadingText('Connecting to Diocesan Sanctuary Database...');

        await new Promise((r) => setTimeout(r, 200));
        setProgress(60);
        setLoadingText('Verifying credentials & access permissions...');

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
            setLoadingText(`Authenticated as ${roleLabel} • Welcome, ${res.user.name}`);

            if (res.state) {
                saveParishState(res.state);
            }

            await new Promise((r) => setTimeout(r, 450));
            window.location.href = '/dashboard';
        } catch (err: unknown) {
            setLoading(false);
            setErrorMessage((err as Error).message || 'Authentication failed. Please check your credentials.');
        }
    };

    const handleLogin = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setErrorMessage('');

        const query = identifier.trim();
        const pinOrPwd = password.trim();

        if (!query) {
            setErrorMessage('Please enter your parishioner email or administrator username.');
            return;
        }

        if (!pinOrPwd) {
            setErrorMessage('Please enter your 4-digit PIN.');
            return;
        }

        await executeAuthSequence(query, pinOrPwd);
    };

    return (
        <>
            <Head title="Login • Our Lady of Fatima Parish Attendance System" />

            {/* FULL VIEWPORT SPLIT LAYOUT */}
            <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#0b172a] overflow-x-hidden relative font-sans select-none">
                {/* Liturgical Seasonal Atmosphere */}
                <LiturgicalAtmosphere season={state.liturgicalSeason} />

                {/* ========================================================================= */}
                {/* LEFT HERO PANEL: Diocesan Identity, Center-Right Large Crest & Stats      */}
                {/* ========================================================================= */}
                <div className="w-full lg:w-[56%] xl:w-[58%] relative overflow-hidden bg-gradient-to-br from-[#06142e] via-[#09224f] to-[#0f3473] text-white flex flex-col justify-between p-4 sm:p-6 md:p-8 lg:p-10 xl:p-12 pb-12 sm:pb-14 lg:pb-10 z-10">
                    {/* Atmospheric Ambient Glow & Lighting Effects */}
                    <div
                        className="pointer-events-none absolute -top-24 -left-24 w-72 sm:w-96 h-72 sm:h-96 rounded-full opacity-30 blur-3xl"
                        style={{
                            background: 'radial-gradient(circle, #38bdf8 0%, #1d4ed8 70%, transparent 100%)',
                        }}
                    />
                    <div
                        className="pointer-events-none absolute bottom-0 right-0 w-80 sm:w-[32rem] h-80 sm:h-[32rem] rounded-full opacity-25 blur-3xl"
                        style={{
                            background: 'radial-gradient(circle, #fbbf24 0%, #2563eb 60%, transparent 100%)',
                        }}
                    />

                    {/* Subtle Marian Watermark Crest */}
                    <div className="pointer-events-none absolute -bottom-16 -right-16 opacity-5 select-none hidden lg:block">
                        <ParishCrest size={400} />
                    </div>

                    {/* Top Row: Official Diocesan Header */}
                    <div className="relative z-10 flex items-center justify-between pb-4 sm:pb-5 border-b border-white/10">
                        <div className="flex items-center gap-2.5 sm:gap-3">
                            <div className="size-10 sm:size-11 rounded-xl bg-white/95 backdrop-blur-md border border-amber-400/40 p-1 flex items-center justify-center shadow-md shrink-0 overflow-hidden ring-1 ring-white/20">
                                <img
                                    src="/images/diocese-digos-crest.png"
                                    alt="Diocese of Digos Coat of Arms"
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[9px] sm:text-[11px] tracking-widest uppercase font-semibold text-sky-200 truncate">
                                    Diocese of Digos &bull; Region XI
                                </span>
                                <span className="block text-xs sm:text-sm font-bold tracking-tight text-white uppercase font-serif truncate">
                                    Our Lady of Fatima Parish
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Middle Section: Centered Majestic Parish Seal & Liturgical Details */}
                    <div className="relative z-10 my-auto py-6 sm:py-8 lg:py-10 w-full flex flex-col items-center text-center max-w-2xl mx-auto space-y-5 sm:space-y-6">
                        {/* Centered Large Majestic Parish Seal */}
                        <div className="relative group flex items-center justify-center">
                            {/* Outermost ambient radiant halo */}
                            <div className="absolute -inset-6 sm:-inset-8 lg:-inset-12 rounded-full bg-gradient-to-tr from-amber-400/30 via-sky-400/40 to-indigo-600/40 blur-2xl sm:blur-3xl opacity-75 group-hover:opacity-100 transition-all duration-700 animate-pulse" />

                            {/* Rotating celestial dashed halo ring */}
                            <div className="absolute -inset-4 sm:-inset-6 rounded-full border border-dashed border-amber-400/40 animate-[spin_40s_linear_infinite]" />

                            {/* Secondary golden glow ring */}
                            <div className="absolute -inset-2 sm:-inset-3 rounded-full border border-amber-300/30 animate-pulse" />

                            {/* Main Medallion Container with Big Seal (Responsive sizing for mobile, tablet, desktop) */}
                            <div className="relative p-3 sm:p-4 lg:p-5 rounded-full bg-gradient-to-b from-[#0a234d] to-[#06142e] border-2 border-amber-400/60 shadow-2xl backdrop-blur-xl ring-4 sm:ring-8 ring-white/10 group-hover:scale-105 transition-transform duration-500 animate-parish-float">
                                <div className="hidden lg:block">
                                    <ParishCrest size={190} showGlow className="drop-shadow-2xl" />
                                </div>
                                <div className="hidden sm:block lg:hidden">
                                    <ParishCrest size={150} showGlow className="drop-shadow-xl" />
                                </div>
                                <div className="block sm:hidden">
                                    <ParishCrest size={120} showGlow className="drop-shadow-lg" />
                                </div>
                            </div>
                        </div>

                        {/* Centered Parish Title */}
                        <div className="max-w-xl mx-auto">
                            <h1 className="font-serif text-lg sm:text-xl lg:text-2xl font-bold tracking-widest text-sky-200 uppercase">
                                Our Lady of Fatima Parish
                            </h1>
                        </div>

                        {/* Live Public Parish Bulletin Feed (Published by Super Admin, visible without login) */}
                        {bulletins.length > 0 && (
                            <div className="w-full max-w-xl text-left pt-2 space-y-2.5">
                                <div className="flex items-center justify-between px-1">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                        <Megaphone className="size-3.5" />
                                        Parish Public Bulletin
                                    </span>
                                    <a
                                        href="/announcements"
                                        className="text-[11px] font-semibold text-sky-200 hover:text-white underline-offset-2 hover:underline"
                                    >
                                        View all &rarr;
                                    </a>
                                </div>
                                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                    {bulletins.slice(0, 4).map((b) => (
                                        <button
                                            key={b.id}
                                            type="button"
                                            onClick={() => setReadingBulletin(b)}
                                            className="w-full text-left rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md p-3 transition-all flex items-start gap-3 cursor-pointer"
                                        >
                                            {b.image_url && (
                                                <img
                                                    src={b.image_url}
                                                    alt={b.title}
                                                    className="size-14 rounded-xl object-cover shrink-0 border border-white/20"
                                                />
                                            )}
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    {b.is_urgent && (
                                                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500 text-white px-2 py-0.5 text-[9px] font-extrabold uppercase">
                                                            <AlertTriangle className="size-2.5" /> Urgent
                                                        </span>
                                                    )}
                                                    <span className="rounded-full bg-amber-400/20 text-amber-200 px-2 py-0.5 text-[9px] font-bold">
                                                        {b.category}
                                                    </span>
                                                    {b.published_at && (
                                                        <span className="text-[10px] text-sky-200/80 inline-flex items-center gap-1">
                                                            <Calendar className="size-2.5" /> {b.published_at}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="font-bold text-xs sm:text-sm text-white line-clamp-1 font-serif">
                                                    {b.title}
                                                </div>
                                                <p className="text-[11px] text-sky-100/85 line-clamp-2 leading-snug">
                                                    {b.excerpt}
                                                </p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>


                    {/* Desktop S-Curve Wave Separator (Seamless fluid transition to right side) */}
                    <div className="hidden lg:block absolute top-0 -right-[1px] bottom-0 w-16 xl:w-24 pointer-events-none z-20">
                        <svg
                            className="h-full w-full fill-white"
                            viewBox="0 0 100 1000"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                        >
                            <path d="M0,0 C60,180 90,320 60,500 C30,680 70,820 100,1000 L100,0 Z" />
                        </svg>
                    </div>

                    {/* Mobile Horizontal Wave Divider (Stacks cleanly on phones/tablets) */}
                    <div className="block lg:hidden absolute bottom-0 left-0 right-0 h-8 pointer-events-none z-20 overflow-hidden leading-none">
                        <svg
                            className="w-full h-full fill-white"
                            viewBox="0 0 1200 120"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                        >
                            <path d="M0,0 C150,90 350,-40 500,60 C650,140 900,10 1200,80 L1200,120 L0,120 Z" />
                        </svg>
                    </div>
                </div>

                {/* ========================================================================= */}
                {/* RIGHT PANEL: Modern High-Contrast Sign In Form & Instant Profile Entry    */}
                {/* ========================================================================= */}
                <div className="w-full lg:w-[44%] xl:w-[42%] bg-white flex flex-col justify-between p-6 sm:p-10 md:p-12 lg:p-14 xl:p-16 relative z-20">
                    <div className="max-w-md w-full mx-auto my-auto space-y-7 sm:space-y-8">

                        {/* Login Header (Clean, logo erased, refined typography) */}
                        <div className="space-y-2">
                            <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200/70 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-800 shadow-2xs">
                                <span className="size-1.5 rounded-full bg-sky-500" />
                                <span>Parish Administration</span>
                            </div>
                            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-serif pt-1">
                                Login
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                                Enter your credentials to access the Parish Attendance &amp; Ministry System.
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
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                                    4-Digit PIN / Password
                                </label>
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
                                className="parish-btn-shine w-full h-12 sm:h-13 rounded-xl bg-gradient-to-r from-[#0b2654] via-[#153a7a] to-[#0b2654] hover:from-[#081e42] hover:to-[#113166] text-sm sm:text-base font-bold text-white shadow-md hover:shadow-lg shadow-[#15284b]/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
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

            {/* Full Public Bulletin Reader Modal (Accessible to Visitors without Login) */}
            {readingBulletin && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in"
                    onClick={() => setReadingBulletin(null)}
                >
                    <div
                        className="w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {readingBulletin.is_urgent && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                                            <AlertTriangle className="size-3" /> Urgent
                                        </span>
                                    )}
                                    <span className="rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold">
                                        {readingBulletin.category}
                                    </span>
                                </div>
                                <h3 className="font-black text-slate-900 text-base sm:text-lg font-serif leading-snug">
                                    {readingBulletin.title}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                    Published {readingBulletin.published_at || 'Recently'} &bull; {readingBulletin.author_name}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setReadingBulletin(null)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
                                aria-label="Close bulletin"
                            >
                                <X className="size-5" />
                            </button>
                        </div>

                        {readingBulletin.image_url && (
                            <img
                                src={readingBulletin.image_url}
                                alt={readingBulletin.title}
                                className="w-full rounded-2xl max-h-64 object-cover border border-slate-200"
                            />
                        )}

                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {readingBulletin.content}
                        </p>

                        {readingBulletin.attachment_url && (
                            <a
                                href={readingBulletin.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                            >
                                <FileText className="size-4" />
                                <span>Download Attachment: {readingBulletin.attachment_name || 'Document'}</span>
                            </a>
                        )}

                        <div className="flex justify-end pt-3 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setReadingBulletin(null)}
                                className="px-4 py-2 rounded-xl bg-[#15284b] text-white text-xs font-bold cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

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

