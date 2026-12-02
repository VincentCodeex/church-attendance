import React from 'react';
import { Head, Link } from '@inertiajs/react';
import { ShieldAlert, ArrowLeft, LayoutDashboard, Home, Lock } from 'lucide-react';

interface Error403Props {
    message?: string;
    userRole?: string;
    requiredRoles?: string[];
    requiredPermissions?: string[];
}

export default function Error403({ message, userRole, requiredRoles, requiredPermissions }: Error403Props) {
    return (
        <>
            <Head title="403 - Access Denied • Our Lady of Fatima Parish" />

            <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-[radial-gradient(ellipse_at_top,_#0f2b5c_0%,_#08142c_55%,_#030814_100%)] text-slate-100 font-sans select-none relative overflow-hidden">
                {/* Ambient glow effects */}
                <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-rose-600/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-blue-600/15 blur-3xl" />

                <div className="w-full max-w-xl bg-slate-900/80 backdrop-blur-xl border border-rose-500/30 rounded-2xl p-6 sm:p-10 text-center shadow-2xl relative z-10">
                    {/* Animated shield badge */}
                    <div className="mx-auto size-20 rounded-full bg-gradient-to-br from-rose-500/20 to-red-900/20 border-2 border-rose-500/40 flex items-center justify-center text-rose-500 mb-6 shadow-[0_0_25px_rgba(239,68,68,0.25)] animate-pulse">
                        <ShieldAlert className="size-10" />
                    </div>

                    <div className="inline-flex items-center gap-2 bg-rose-500/15 text-rose-300 border border-rose-500/30 px-3.5 py-1 rounded-full text-xs font-bold tracking-wider uppercase mb-4">
                        <Lock className="size-3.5" />
                        <span>Security Enforcement • HTTP 403</span>
                    </div>

                    <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight font-serif mb-2">
                        403 - Access Denied
                    </h1>
                    <p className="text-sm sm:text-base font-semibold text-rose-300 mb-4">
                        You do not have permission to access this resource.
                    </p>

                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-md mx-auto mb-6">
                        {message ||
                            'Your identity was verified, but your assigned role and permissions do not authorize access to this protected area. Directly manipulating URLs or accessing restricted resources without appropriate privileges is prohibited.'}
                    </p>

                    {(userRole || requiredRoles?.length || requiredPermissions?.length) && (
                        <div className="bg-slate-950/60 border border-white/10 rounded-xl p-3.5 sm:p-4 mb-6 text-left text-xs space-y-1.5 max-w-md mx-auto">
                            {userRole && (
                                <div className="text-slate-400">
                                    <strong className="text-slate-200">Your Current Role:</strong>{' '}
                                    <span className="text-rose-400 font-semibold uppercase">{userRole.replace('_', ' ')}</span>
                                </div>
                            )}
                            {requiredRoles && requiredRoles.length > 0 && (
                                <div className="text-slate-400">
                                    <strong className="text-slate-200">Required Role:</strong>{' '}
                                    <span className="text-sky-300 font-semibold">{requiredRoles.join(', ')}</span>
                                </div>
                            )}
                            {requiredPermissions && requiredPermissions.length > 0 && (
                                <div className="text-slate-400">
                                    <strong className="text-slate-200">Required Permission:</strong>{' '}
                                    <span className="text-emerald-300 font-semibold">{requiredPermissions.join(', ')}</span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                            type="button"
                            onClick={() => window.history.back()}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                        >
                            <ArrowLeft className="size-4" />
                            <span>Go Back</span>
                        </button>

                        <a
                            href="/dashboard"
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-600/30 transition cursor-pointer"
                        >
                            <LayoutDashboard className="size-4" />
                            <span>My Dashboard</span>
                        </a>

                        <a
                            href="/"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                        >
                            <Home className="size-4" />
                            <span>Portal Home</span>
                        </a>
                    </div>

                    <div className="mt-8 pt-4 border-t border-white/10 text-[11px] text-slate-500">
                        Our Lady of Fatima Parish • Diocese of Digos • Server-Side Authorization Enforced
                    </div>
                </div>
            </div>
        </>
    );
}
