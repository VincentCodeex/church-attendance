import React, { useState } from 'react';
import { Head, usePage } from '@inertiajs/react';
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
    ArrowRight,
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
        setLoadingText('Connecting to Parish Database...');

        await new Promise((r) => setTimeout(r, 180));
        setProgress(60);
        setLoadingText('Verifying credentials & permissions...');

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
            setLoadingText(`Signed in as ${roleLabel} • ${res.user.name}`);

            if (res.state) {
                saveParishState(res.state);
            }

            await new Promise((r) => setTimeout(r, 380));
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
            setErrorMessage('Please enter your email or username.');
            return;
        }

        if (!pinOrPwd) {
            setErrorMessage('Please enter your 4-digit PIN or password.');
            return;
        }

        await executeAuthSequence(query, pinOrPwd);
    };

    return (
        <>
            <Head title="Sign In • Our Lady of Fatima Parish" />

            {/* Full-Viewport Architectural Glassmorphism Split Layout */}
            <div className="min-h-screen w-full flex flex-col lg:flex-row parish-ambient-bg overflow-x-hidden relative font-sans">
                <LiturgicalAtmosphere season={state.liturgicalSeason} />

                {/* ================================================================= */}
                {/* LEFT SHOWCASE PANEL: Real Parish Church Photo + Glass Bulletin     */}
                {/* ================================================================= */}
                <div className="w-full lg:w-[56%] xl:w-[58%] relative overflow-hidden bg-[#0b1933] text-white flex flex-col justify-between p-5 sm:p-8 lg:p-10 xl:p-12 z-10">
                    {/* Ambient Church Architectural Backdrop */}
                    <div
                        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25 scale-105"
                        style={{ backgroundImage: "url('/images/fatima-parish-church.jpg')" }}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#07152e]/95 via-[#0c2147]/88 to-[#133263]/82" />
                    <div
                        className="pointer-events-none absolute -top-24 -left-24 size-80 rounded-full opacity-25 blur-3xl"
                        style={{ background: 'radial-gradient(circle, #f5c156 0%, transparent 70%)' }}
                    />
                    <div
                        className="pointer-events-none absolute -bottom-24 -right-16 size-96 rounded-full opacity-20 blur-3xl"
                        style={{ background: 'radial-gradient(circle, #38bdf8 0%, transparent 70%)' }}
                    />

                    {/* Top Brand Bar */}
                    <div className="relative z-10 flex items-center justify-between gap-3 pb-4 border-b border-white/12">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="size-11 rounded-2xl bg-white/95 p-1 flex items-center justify-center shadow-lg ring-1 ring-amber-300/40 shrink-0">
                                <img
                                    src="/images/diocese-digos-crest.png"
                                    alt="Diocese of Digos Coat of Arms"
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[10px] tracking-[0.18em] uppercase font-bold text-amber-300 truncate">
                                    Diocese of Digos &bull; Davao del Sur
                                </span>
                                <span className="block text-sm sm:text-base font-bold tracking-tight text-white font-serif truncate">
                                    Our Lady of Fatima Parish
                                </span>
                            </div>
                        </div>
                        {state.liturgicalSeason && (
                            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-amber-300/25 px-3 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-md shrink-0">
                                <span className="size-1.5 rounded-full bg-amber-400" />
                                {state.liturgicalSeason}
                            </span>
                        )}
                    </div>

                    {/* Center Sanctuary Card with Cleaned Parish Church Image + Crest */}
                    <div className="relative z-10 my-6 lg:my-auto w-full max-w-2xl mx-auto space-y-5 parish-page-enter">
                        <div className="glass-panel-dark rounded-3xl overflow-hidden">
                            <div className="relative h-44 sm:h-56 lg:h-60 w-full overflow-hidden bg-white">
                                <img
                                    src="/images/fatima-parish-church.jpg"
                                    alt="Our Lady of Fatima Parish Church"
                                    className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-[1.03]"
                                />
                                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#091834]/90 via-[#091834]/20 to-transparent" />
                                <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="size-12 sm:size-14 rounded-2xl bg-[#0b1b38]/90 border border-amber-300/50 p-1 shadow-xl backdrop-blur-md shrink-0">
                                            <ParishCrest size={48} className="w-full h-full" />
                                        </div>
                                        <div className="min-w-0">
                                            <span className="block text-[10px] font-bold uppercase tracking-widest text-amber-300">
                                                Parish Management Portal
                                            </span>
                                            <h1 className="font-serif text-base sm:text-xl font-bold text-white leading-tight truncate">
                                                Our Lady of Fatima Parish
                                            </h1>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Public Parish Bulletin Feed (Super Admin published — visible without login) */}
                        {bulletins.length > 0 && (
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between px-1">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                        <Megaphone className="size-3.5" />
                                        Public Parish Bulletin
                                    </span>
                                    <a
                                        href="/announcements"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-200 hover:text-white transition-colors"
                                    >
                                        <span>All Bulletins</span>
                                        <ArrowRight className="size-3" />
                                    </a>
                                </div>
                                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {bulletins.slice(0, 4).map((b) => (
                                        <button
                                            key={b.id}
                                            type="button"
                                            onClick={() => setReadingBulletin(b)}
                                            className="w-full text-left glass-panel-dark hover:bg-white/15 rounded-2xl p-3.5 transition-all flex items-start gap-3 cursor-pointer group"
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
                                                <div className="font-bold text-xs sm:text-sm text-white group-hover:text-amber-200 transition-colors line-clamp-1 font-serif">
                                                    {b.title}
                                                </div>
                                                <p className="text-[11px] text-slate-200/85 line-clamp-2 leading-snug">
                                                    {b.excerpt}
                                                </p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Subtle Footer */}
                    <div className="relative z-10 hidden lg:flex items-center justify-between pt-4 border-t border-white/10 text-[11px] text-slate-300/80">
                        <span>Our Lady of Fatima Parish &bull; Digos City</span>
                        <span className="font-serif italic text-amber-200/90">&ldquo;Cura Dei Genetrix&rdquo;</span>
                    </div>
                </div>

                {/* ================================================================= */}
                {/* RIGHT SIGN-IN PANEL: Elevated Frosted Glass Card                   */}
                {/* ================================================================= */}
                <div className="w-full lg:w-[44%] xl:w-[42%] flex flex-col justify-between p-5 sm:p-8 lg:p-12 xl:p-14 relative z-20">
                    <div className="max-w-md w-full mx-auto my-auto glass-card rounded-3xl p-6 sm:p-8 space-y-6 parish-page-enter">
                        <div className="space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#15284b]/8 border border-[#15284b]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#15284b]">
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                Parish Portal
                            </span>
                            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-serif pt-1">
                                Sign in
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500">
                                Enter your email or username and 4-digit PIN.
                            </p>
                        </div>

                        {activeNotice && !errorMessage && (
                            <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                                <ShieldAlert className="size-4.5 text-amber-600 shrink-0 mt-0.5" />
                                <p className="font-medium leading-relaxed">{activeNotice}</p>
                            </div>
                        )}

                        {errorMessage && (
                            <div className="rounded-2xl bg-rose-50/95 border border-rose-200 p-3.5 text-xs text-rose-700 flex items-start gap-2">
                                <AlertTriangle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                                <span className="font-medium">{errorMessage}</span>
                            </div>
                        )}

                        <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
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
                                        placeholder="Enter your email or username"
                                        autoComplete="off"
                                        data-1p-ignore="true"
                                        data-lpignore="true"
                                        data-form-type="other"
                                        disabled={loading}
                                        className="w-full h-12 rounded-xl border border-slate-300/90 bg-white/95 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:ring-4 focus:ring-[#15284b]/10 transition-all font-medium disabled:bg-slate-50"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                    4-Digit PIN / Password
                                </label>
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
                                        placeholder="Enter your 4-digit PIN or password"
                                        autoComplete="new-password"
                                        data-1p-ignore="true"
                                        data-lpignore="true"
                                        data-form-type="other"
                                        disabled={loading}
                                        className="w-full h-12 rounded-xl border border-slate-300/90 bg-white/95 pl-10 pr-12 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#15284b] focus:ring-4 focus:ring-[#15284b]/10 transition-all font-medium disabled:bg-slate-50"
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

                            <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-0.5">
                                <input
                                    type="checkbox"
                                    checked={rememberSession}
                                    disabled={loading}
                                    onChange={(e) => setRememberSession(e.target.checked)}
                                    className="size-4 rounded border-slate-300 text-[#15284b] cursor-pointer"
                                />
                                <span className="text-xs text-slate-600 font-medium">Keep session active</span>
                            </label>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full h-12 rounded-xl btn-parish-primary text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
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

                        <div className="pt-4 border-t border-slate-200/70">
                            <a
                                href="/announcements"
                                className="w-full flex items-center justify-between rounded-2xl border border-amber-200/80 bg-amber-50/75 hover:bg-amber-100/75 px-3.5 py-3 transition-all group"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="size-9 rounded-xl bg-[#15284b] text-amber-300 flex items-center justify-center shrink-0 shadow-xs">
                                        <Megaphone className="size-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-slate-900 truncate">
                                            Public Parish Bulletin &amp; Mass Schedules
                                        </div>
                                        <div className="text-[11px] text-slate-600 truncate">
                                            View announcements without signing in
                                        </div>
                                    </div>
                                </div>
                                <ArrowRight className="size-4 text-[#15284b] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                            </a>
                        </div>
                    </div>

                    <div className="pt-5 text-center text-xs text-slate-400 font-medium">
                        Diocese of Digos &bull; Davao del Sur
                    </div>
                </div>
            </div>

            {/* Full Public Bulletin Reader Modal */}
            {readingBulletin && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop p-3 sm:p-4"
                    onClick={() => setReadingBulletin(null)}
                >
                    <div
                        className="w-full max-w-lg rounded-3xl glass-modal p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-3">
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
                                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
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
                                <span>{readingBulletin.attachment_name || 'Download Attachment'}</span>
                            </a>
                        )}

                        <div className="flex justify-end pt-3 border-t border-slate-200/70">
                            <button
                                type="button"
                                onClick={() => setReadingBulletin(null)}
                                className="px-4 py-2 rounded-xl btn-parish-primary text-xs font-bold cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Glassmorphic Authentication Overlay */}
            {loading && (
                <div className="fixed inset-0 z-50 flex items-center justify-center glass-backdrop">
                    <div className="w-full max-w-sm mx-4 rounded-3xl glass-panel-dark p-7 text-center text-white space-y-4">
                        <div className="relative mx-auto inline-flex items-center justify-center">
                            <div className="size-18 rounded-2xl bg-[#081a38] border border-amber-400/50 p-1.5 shadow-xl">
                                <ParishCrest size={60} className="w-full h-full" />
                            </div>
                            <div className="absolute -bottom-1 -right-1 size-6 rounded-full bg-emerald-500 border-2 border-[#0c224a] flex items-center justify-center">
                                {progress >= 100 ? (
                                    <CheckCircle2 className="size-3.5 text-white" />
                                ) : (
                                    <Loader2 className="size-3 text-white animate-spin" />
                                )}
                            </div>
                        </div>

                        <div>
                            <h3 className="text-base font-bold font-serif">Verifying Access</h3>
                            <p className="text-xs text-sky-200 mt-1">{loadingText}</p>
                        </div>

                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500 transition-all duration-300"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
