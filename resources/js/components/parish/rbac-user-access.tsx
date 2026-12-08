import React, { useState, useMemo } from 'react';
import {
    Users,
    Shield,
    ShieldCheck,
    UserCheck,
    Plus,
    Search,
    ChevronRight,
    Lock,
    Key,
    UserPlus,
    AlertCircle,
    Check,
    X,
    RefreshCw,
} from 'lucide-react';
import { RbacUser, ParishRole } from '@/types/parish';
import { apiUpdateUserRole, apiCreateRbacAdmin, apiSyncAllRoles } from '@/lib/parish-api';
import { ParishState } from '@/lib/parish-store';

interface RbacUserAccessProps {
    users: RbacUser[];
    roles: ParishRole[];
    state: ParishState;
    onStateChange: (newState: ParishState) => void;
}

export function RbacUserAccess({
    users,
    roles,
    state,
    onStateChange,
}: RbacUserAccessProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [showAddAdminModal, setShowAddAdminModal] = useState(false);

    // Add Staff / Super Admin Form
    const [newAdminName, setNewAdminName] = useState('');
    const [newAdminEmail, setNewAdminEmail] = useState('');
    const [newAdminRole, setNewAdminRole] = useState<'super_admin' | 'staff'>('staff');
    const [newAdminPin, setNewAdminPin] = useState('');
    const [newAdminTitle, setNewAdminTitle] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSyncingRoles, setIsSyncingRoles] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    const formatRoleDisplay = (slug: string) => {
        if (slug === 'super_admin' || slug === 'Super Admin') return 'Super Admin';
        if (slug === 'staff' || slug === 'Staff') return 'Staff';
        if (slug === 'servant' || slug === 'Servant') return 'Servant';
        return 'Parishioner';
    };

    // Summary counts across the exact 4 primary roles
    const superAdminsCount = users.filter((u) => u.role === 'super_admin').length;
    const staffCount = users.filter((u) => u.role === 'staff').length;
    const servantsCount = users.filter((u) => u.role === 'servant').length;
    const parishionersCount = users.filter((u) => u.role === 'parishioner').length;

    const handleSyncAllRoles = async () => {
        setIsSyncingRoles(true);
        try {
            const res = await apiSyncAllRoles();
            if (res.state) {
                onStateChange(res.state);
            }
            setSuccessMessage(res.message || 'All user roles synchronized automatically.');
            setTimeout(() => setSuccessMessage(''), 5000);
        } catch (err: unknown) {
            alert((err as Error).message || 'Role synchronization failed');
        } finally {
            setIsSyncingRoles(false);
        }
    };

    // Filter users
    const filteredUsers = useMemo(() => {
        return users.filter((u) => {
            const matchesSearch =
                u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (u.memberId && u.memberId.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (u.ministry && u.ministry.toLowerCase().includes(searchQuery.toLowerCase()));

            const displayRole = formatRoleDisplay(u.role);
            const matchesRole = roleFilter === 'all' || u.role === roleFilter || displayRole === roleFilter;

            return matchesSearch && matchesRole;
        });
    }, [users, searchQuery, roleFilter]);

    // Handle Quick Role Change for a user
    const handleChangeRole = async (user: RbacUser, newRole: string) => {
        if (user.role === newRole) return;

        if (user.role === 'super_admin' && superAdminsCount <= 1) {
            alert('Cannot remove the sole Super Admin in the system.');
            return;
        }

        const confirmMsg = `Change ${user.name}'s role from '${user.role}' to '${newRole}'? Their sidebar access will immediately reflect their new role.`;
        if (!confirm(confirmMsg)) return;

        try {
            const res = await apiUpdateUserRole(user.id, newRole);
            if (res.state) {
                onStateChange(res.state);
            }
            setSuccessMessage(`Role for ${user.name} updated to ${newRole}.`);
            setTimeout(() => setSuccessMessage(''), 4000);
        } catch (err: unknown) {
            alert((err as Error).message || 'Failed to update user role');
        }
    };

    // Handle Create Super Admin or Admin
    const handleCreateAdmin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newAdminName.trim() || !newAdminEmail.trim() || !newAdminPin.trim()) {
            setErrorMessage('Please fill in all required fields.');
            return;
        }

        if (newAdminPin.length !== 4 || !/^\d{4}$/.test(newAdminPin)) {
            setErrorMessage('PIN must be exactly 4 digits.');
            return;
        }

        setIsSubmitting(true);
        setErrorMessage('');
        try {
            const res = await apiCreateRbacAdmin({
                name: newAdminName.trim(),
                email: newAdminEmail.trim(),
                role: newAdminRole,
                pin: newAdminPin.trim(),
                title: newAdminTitle.trim() || undefined,
            });
            if (res.state) {
                onStateChange(res.state);
            }
            setShowAddAdminModal(false);
            setNewAdminName('');
            setNewAdminEmail('');
            setNewAdminPin('');
            setNewAdminTitle('');
            setSuccessMessage(`${newAdminName} was successfully registered.`);
            setTimeout(() => setSuccessMessage(''), 4000);
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to register administrator');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header & Breadcrumbs */}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <span>Dashboard</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span>Admin</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span className="text-amber-600 font-bold">User Access Control</span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                    <div>
                        <span className="text-[10px] font-extrabold tracking-widest uppercase text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            ACCESS CONTROL &amp; APPOINTMENTS
                        </span>
                        <h2 className="text-2xl font-bold text-slate-900 font-serif mt-1">
                            User Role Assignment
                        </h2>
                        <p className="text-xs text-slate-600">
                            Fr. Larry’s Parishioner &amp; Officer Access Control Panel. Change any user&apos;s role and appoint co-administrators anytime.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <button
                            type="button"
                            disabled={isSyncingRoles}
                            onClick={handleSyncAllRoles}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition-all cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw className={`size-4 text-[#15284b] ${isSyncingRoles ? 'animate-spin' : ''}`} />
                            <span>{isSyncingRoles ? 'Synchronizing...' : 'Auto-Sync Roles'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setErrorMessage('');
                                setShowAddAdminModal(true);
                            }}
                            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400 transition-all cursor-pointer"
                        >
                            <UserPlus className="size-4 text-slate-950" />
                            <span>Add Staff / Super Admin</span>
                        </button>
                    </div>
                </div>
            </div>

            {successMessage && (
                <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-bold text-emerald-800 shadow-xs">
                    <Check className="size-4 shrink-0 text-emerald-600" />
                    <span>{successMessage}</span>
                </div>
            )}

            {/* Stat Cards (4 Primary Roles) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                            SUPER ADMIN
                        </span>
                        <Shield className="size-4 text-amber-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-amber-700 font-mono">
                        {superAdminsCount}
                    </div>
                </div>

                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                            STAFF
                        </span>
                        <ShieldCheck className="size-4 text-indigo-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-indigo-700 font-mono">
                        {staffCount}
                    </div>
                </div>

                <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
                            SERVANTS
                        </span>
                        <Users className="size-4 text-sky-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-sky-700 font-mono">
                        {servantsCount}
                    </div>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                            PARISHIONERS
                        </span>
                        <UserCheck className="size-4 text-emerald-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono">
                        {parishionersCount}
                    </div>
                </div>
            </div>

            {/* Filter / Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <div className="relative w-full sm:w-72">
                        <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search by name, email, or ministry..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                        />
                    </div>

                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer shrink-0"
                    >
                        <option value="all">Role: All</option>
                        {roles.map((r) => (
                            <option key={r.id} value={r.name}>
                                {r.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="text-xs text-slate-500 font-medium">
                    Showing <strong className="text-slate-900">{filteredUsers.length}</strong> members
                </div>
            </div>

            {/* Users Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="py-3.5 px-5">USER / NAME</th>
                                <th className="py-3.5 px-5">EMAIL &amp; PIN</th>
                                <th className="py-3.5 px-5">MINISTRY &amp; ZONE</th>
                                <th className="py-3.5 px-5">ASSIGNED ROLE</th>
                                <th className="py-3.5 px-5 text-right">CHANGE ACCESS</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                            {filteredUsers.map((user) => {
                                const isSuperAdmin = user.role === 'super_admin';

                                return (
                                    <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                                        {/* USER / NAME */}
                                        <td className="py-4 px-5 align-middle whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className={`size-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                                                        isSuperAdmin
                                                            ? 'bg-amber-500 text-slate-950'
                                                            : user.role === 'staff'
                                                            ? 'bg-indigo-600 text-white'
                                                            : user.role === 'servant'
                                                            ? 'bg-sky-600 text-white'
                                                            : 'bg-slate-800 text-white'
                                                    }`}
                                                >
                                                    {user.name
                                                        .split(' ')
                                                        .map((n) => n[0])
                                                        .slice(0, 2)
                                                        .join('')}
                                                </div>
                                                <div>
                                                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                                        <span>{user.name}</span>
                                                        {isSuperAdmin && (
                                                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold border border-amber-200">
                                                                Protected Super Admin
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                                        {user.memberId || 'Registered Account'}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        {/* EMAIL & PIN */}
                                        <td className="py-4 px-5 align-middle whitespace-nowrap">
                                            <div className="font-medium text-slate-700">{user.email}</div>
                                            <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                                                <Key className="size-3 text-slate-400" />
                                                <span className="font-mono font-semibold text-slate-600">
                                                    PIN: {user.pin ? user.pin : '••••'}
                                                </span>
                                            </div>
                                        </td>

                                        {/* MINISTRY & ZONE */}
                                        <td className="py-4 px-5 align-middle whitespace-nowrap">
                                            {user.ministry ? (
                                                <div>
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                                                        {user.ministry}
                                                    </span>
                                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                                        {user.zone} {user.gkk ? `• ${user.gkk}` : ''}
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-slate-400 italic text-[11px]">
                                                    {user.title || 'Parish Staff / Clergy'}
                                                </span>
                                            )}
                                        </td>

                                        {/* CURRENT ROLE BADGE */}
                                        <td className="py-4 px-5 align-middle whitespace-nowrap">
                                            <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                                    isSuperAdmin
                                                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                                                        : user.role === 'staff'
                                                        ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                                                        : user.role === 'servant'
                                                        ? 'bg-sky-100 text-sky-900 border-sky-300'
                                                        : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                                }`}
                                            >
                                                {isSuperAdmin ? <Shield className="size-3 text-amber-700" /> : null}
                                                {formatRoleDisplay(user.role)}
                                            </span>
                                        </td>

                                        {/* CHANGE ROLE SELECTOR */}
                                        <td className="py-4 px-5 align-middle text-right whitespace-nowrap">
                                            <select
                                                value={formatRoleDisplay(user.role)}
                                                onChange={(e) => handleChangeRole(user, e.target.value)}
                                                className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-amber-500 cursor-pointer"
                                            >
                                                {roles.map((r) => (
                                                    <option key={r.id} value={r.name}>
                                                        Assign {r.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* =========================================================================
                MODAL: Add Super Admin or Admin
               ========================================================================= */}
            {showAddAdminModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 font-serif">
                                    Add Administrator
                                </h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    Register an official parish administrator or co-super admin with a 4-digit PIN.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAddAdminModal(false)}
                                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        {errorMessage && (
                            <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                                <AlertCircle className="size-4 shrink-0" />
                                <span>{errorMessage}</span>
                            </div>
                        )}

                        <form onSubmit={handleCreateAdmin} className="mt-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Full Name &amp; Title
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Fr. Assistant Pastor / Bro. Sacristan Head"
                                    value={newAdminName}
                                    onChange={(e) => setNewAdminName(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Official Email Address
                                </label>
                                <input
                                    type="email"
                                    placeholder="e.g. assistant@fatimaparish.ph"
                                    value={newAdminEmail}
                                    onChange={(e) => setNewAdminEmail(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        Access Role Level
                                    </label>
                                    <select
                                        value={newAdminRole}
                                        onChange={(e) => setNewAdminRole(e.target.value as 'super_admin' | 'staff')}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500 cursor-pointer"
                                    >
                                        <option value="staff">Staff (Parish Office)</option>
                                        <option value="super_admin">Super Admin (Master)</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        4-Digit Login PIN
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={4}
                                        placeholder="e.g. 2026"
                                        value={newAdminPin}
                                        onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                        required
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-mono font-bold tracking-widest text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Position Title (Optional)
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Parochial Vicar / PPC Vice-President"
                                    value={newAdminTitle}
                                    onChange={(e) => setNewAdminTitle(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>

                            <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowAddAdminModal(false)}
                                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? 'Registering...' : 'Register Administrator'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
