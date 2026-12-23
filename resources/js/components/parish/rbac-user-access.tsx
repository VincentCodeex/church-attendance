import React, { useState, useMemo } from 'react';
import {
    Users,
    Shield,
    ShieldCheck,
    UserCheck,
    Search,
    ChevronRight,
    ChevronLeft,
    Key,
    UserPlus,
    AlertCircle,
    Check,
    X,
    RefreshCw,
    Edit2,
    Power,
    KeyRound,
} from 'lucide-react';
import { RbacUser, ParishRole } from '@/types/parish';
import {
    apiUpdateUserRole,
    apiCreateRbacAdmin,
    apiSyncAllRoles,
    apiUpdateUserAccount,
    apiToggleUserStatus,
    apiResetUserPassword,
} from '@/lib/parish-api';
import { ParishState } from '@/lib/parish-store';

interface RbacUserAccessProps {
    users: RbacUser[];
    roles: ParishRole[];
    state: ParishState;
    onStateChange: (newState: ParishState) => void;
    currentUserId?: string;
}

export function RbacUserAccess({
    users,
    roles,
    state,
    onStateChange,
    currentUserId,
}: RbacUserAccessProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 10;

    // Create User Modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [newName, setNewName] = useState('');
    const [newEmail, setNewEmail] = useState('');
    const [newRole, setNewRole] = useState<'super_admin' | 'staff' | 'servant' | 'parishioner'>('staff');
    const [newPin, setNewPin] = useState('');
    const [newTitle, setNewTitle] = useState('');

    // Edit User Modal
    const [editingUser, setEditingUser] = useState<RbacUser | null>(null);
    const [editName, setEditName] = useState('');
    const [editEmail, setEditEmail] = useState('');
    const [editTitle, setEditTitle] = useState('');
    const [editStatus, setEditStatus] = useState<'active' | 'inactive'>('active');
    const [editIsParishPriest, setEditIsParishPriest] = useState(false);
    const [editCanHandleAppointments, setEditCanHandleAppointments] = useState(false);

    // Reset Password / PIN Modal
    const [resettingUser, setResettingUser] = useState<RbacUser | null>(null);
    const [resetSecret, setResetSecret] = useState('');

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSyncingRoles, setIsSyncingRoles] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    const activeUserId = currentUserId || state.currentUser?.id;

    const formatRoleDisplay = (slug: string) => {
        if (slug === 'super_admin' || slug === 'Super Admin') return 'Super Admin';
        if (slug === 'staff' || slug === 'Staff') return 'Staff';
        if (slug === 'servant' || slug === 'Servant') return 'Servant';
        return 'Parishioner';
    };

    const isUserActive = (u: RbacUser) => (u.status || 'active').toLowerCase() !== 'inactive';

    // Summary counts across the exact 4 primary roles
    const superAdminsCount = users.filter((u) => u.role === 'super_admin').length;
    const staffCount = users.filter((u) => u.role === 'staff').length;
    const servantsCount = users.filter((u) => u.role === 'servant').length;
    const parishionersCount = users.filter((u) => u.role === 'parishioner').length;

    const showSuccess = (msg: string) => {
        setSuccessMessage(msg);
        setTimeout(() => setSuccessMessage(''), 4500);
    };

    const handleSyncAllRoles = async () => {
        setIsSyncingRoles(true);
        try {
            const res = await apiSyncAllRoles();
            if (res.state) {
                onStateChange(res.state);
            }
            showSuccess(res.message || 'All user roles synchronized automatically.');
        } catch (err: unknown) {
            alert((err as Error).message || 'Role synchronization failed');
        } finally {
            setIsSyncingRoles(false);
        }
    };

    // Filter users
    const filteredUsers = useMemo(() => {
        return users.filter((u) => {
            const q = searchQuery.trim().toLowerCase();
            const matchesSearch =
                !q ||
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.memberId && u.memberId.toLowerCase().includes(q)) ||
                (u.ministry && u.ministry.toLowerCase().includes(q));

            const displayRole = formatRoleDisplay(u.role);
            const matchesRole = roleFilter === 'all' || u.role === roleFilter || displayRole === roleFilter;

            const active = isUserActive(u);
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && active) ||
                (statusFilter === 'inactive' && !active);

            return matchesSearch && matchesRole && matchesStatus;
        });
    }, [users, searchQuery, roleFilter, statusFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedUsers = filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize);

    // Handle Role Change
    const handleChangeRole = async (user: RbacUser, newRoleName: string) => {
        if (formatRoleDisplay(user.role) === newRoleName) return;

        if (String(user.id) === String(activeUserId)) {
            alert('You cannot modify your own role.');
            return;
        }

        if (user.role === 'super_admin' && superAdminsCount <= 1) {
            alert('Cannot remove the sole Super Admin in the system.');
            return;
        }

        if (!confirm(`Change ${user.name}'s role to '${newRoleName}'?`)) return;

        try {
            const res = await apiUpdateUserRole(user.id, newRoleName);
            if (res.state) {
                onStateChange(res.state);
            }
            showSuccess(`Role for ${user.name} updated to ${newRoleName}.`);
        } catch (err: unknown) {
            alert((err as Error).message || 'Failed to update user role');
        }
    };

    // Create User Account
    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage('');

        if (!newName.trim() || !newEmail.trim() || !newPin.trim()) {
            setErrorMessage('Please fill in all required fields.');
            return;
        }
        if (!/^\d{4}$/.test(newPin.trim())) {
            setErrorMessage('Login PIN must be exactly 4 numeric digits.');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await apiCreateRbacAdmin({
                name: newName.trim(),
                email: newEmail.trim().toLowerCase(),
                role: newRole,
                pin: newPin.trim(),
                title: newTitle.trim() || undefined,
            });
            if (res.state) {
                onStateChange(res.state);
            }
            setShowAddModal(false);
            setNewName('');
            setNewEmail('');
            setNewPin('');
            setNewTitle('');
            showSuccess(res.message || 'User account created successfully.');
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to create user account.');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Open Edit Modal
    const handleOpenEdit = (u: RbacUser) => {
        setEditingUser(u);
        setEditName(u.name);
        setEditEmail(u.email);
        setEditTitle(u.title || '');
        setEditStatus(isUserActive(u) ? 'active' : 'inactive');
        setEditIsParishPriest(Boolean(u.isParishPriest));
        setEditCanHandleAppointments(Boolean(u.canHandleAppointments));
        setErrorMessage('');
    };

    // Save User Edit
    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        setErrorMessage('');

        if (!editName.trim() || !editEmail.trim()) {
            setErrorMessage('Name and email are required.');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await apiUpdateUserAccount(editingUser.id, {
                name: editName.trim(),
                email: editEmail.trim().toLowerCase(),
                status: editStatus,
                title: editTitle.trim() || undefined,
                is_parish_priest: editingUser.role === 'super_admin' ? editIsParishPriest : false,
                can_handle_appointments: ['super_admin', 'staff'].includes(editingUser.role) ? editCanHandleAppointments : false,
            });
            if (res.state) {
                onStateChange(res.state);
            }
            setEditingUser(null);
            showSuccess(res.message || 'User updated successfully.');
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to update user.');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Activate / Deactivate Account
    const handleToggleStatus = async (u: RbacUser) => {
        if (String(u.id) === String(activeUserId)) {
            alert('You cannot deactivate your own account.');
            return;
        }
        const active = isUserActive(u);
        const nextStatus: 'active' | 'inactive' = active ? 'inactive' : 'active';
        const actionLabel = active ? 'deactivate' : 'activate';
        if (!confirm(`Are you sure you want to ${actionLabel} ${u.name}'s account?`)) return;

        try {
            const res = await apiToggleUserStatus(u.id, nextStatus);
            if (res.state) {
                onStateChange(res.state);
            }
            showSuccess(res.message || `Account ${actionLabel}d.`);
        } catch (err: unknown) {
            alert((err as Error).message || 'Failed to update account status.');
        }
    };

    // Reset Password / PIN
    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!resettingUser) return;
        setErrorMessage('');

        if (resetSecret.trim().length < 4) {
            setErrorMessage('Enter a 4-digit PIN or a password of at least 4 characters.');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await apiResetUserPassword(resettingUser.id, resetSecret.trim());
            if (res.state) {
                onStateChange(res.state);
            }
            setResettingUser(null);
            setResetSecret('');
            showSuccess(res.message || 'Credentials reset successfully.');
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to reset password/PIN.');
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
                    <span>Administration</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span className="text-amber-600 font-bold">User Management</span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                    <h2 className="text-2xl font-bold text-slate-900 font-serif">
                        User Management
                    </h2>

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
                                setShowAddModal(true);
                            }}
                            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400 transition-all cursor-pointer"
                        >
                            <UserPlus className="size-4 text-slate-950" />
                            <span>Add User Account</span>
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
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">SUPER ADMIN</span>
                        <Shield className="size-4 text-amber-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-amber-700 font-mono">{superAdminsCount}</div>
                </div>

                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">STAFF</span>
                        <ShieldCheck className="size-4 text-indigo-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-indigo-700 font-mono">{staffCount}</div>
                </div>

                <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800">SERVANTS</span>
                        <Users className="size-4 text-sky-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-sky-700 font-mono">{servantsCount}</div>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">PARISHIONERS</span>
                        <UserCheck className="size-4 text-emerald-600" />
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono">{parishionersCount}</div>
                </div>
            </div>

            {/* Filter / Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <div className="relative w-full sm:w-72">
                        <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search by name, email, or ministry..."
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                        />
                    </div>

                    <select
                        value={roleFilter}
                        onChange={(e) => {
                            setRoleFilter(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
                    >
                        <option value="all">Role: All</option>
                        {roles.map((r) => (
                            <option key={r.id} value={r.name}>{r.name}</option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                            setCurrentPage(1);
                        }}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
                    >
                        <option value="all">Status: All</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                    </select>
                </div>

                <div className="text-xs text-slate-500 font-medium whitespace-nowrap">
                    Showing <strong className="text-slate-900">{filteredUsers.length}</strong> accounts
                </div>
            </div>

            {/* Users Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="py-3.5 px-5">USER / NAME</th>
                                <th className="py-3.5 px-4">EMAIL</th>
                                <th className="py-3.5 px-4">STATUS</th>
                                <th className="py-3.5 px-4">ASSIGNED ROLE</th>
                                <th className="py-3.5 px-5 text-right">ACTIONS</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                            {paginatedUsers.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-10 text-center text-slate-400">
                                        No user accounts match the current search or filter.
                                    </td>
                                </tr>
                            ) : (
                                paginatedUsers.map((user) => {
                                    const isSuperAdmin = user.role === 'super_admin';
                                    const active = isUserActive(user);
                                    const isSelf = String(user.id) === String(activeUserId);

                                    return (
                                        <tr key={user.id} className={`hover:bg-slate-50/60 transition-colors ${!active ? 'bg-slate-50/70 opacity-75' : ''}`}>
                                            <td className="py-3.5 px-5 align-middle whitespace-nowrap">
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
                                                        {user.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                                            <span>{user.name}</span>
                                                            {isSelf && (
                                                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-bold">
                                                                    You
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                                            {user.ministry ? `${user.ministry} • ${user.zone || ''}` : user.title || user.memberId || 'Registered Account'}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                                <div className="font-medium text-slate-700">{user.email}</div>
                                                <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                                                    <Key className="size-3" />
                                                    <span>Credentials protected</span>
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                                        active
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                                    }`}
                                                >
                                                    <span className={`size-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                    {active ? 'Active' : 'Inactive'}
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                                <select
                                                    value={formatRoleDisplay(user.role)}
                                                    disabled={isSelf}
                                                    onChange={(e) => handleChangeRole(user, e.target.value)}
                                                    title={isSelf ? 'You cannot modify your own role' : 'Change assigned role'}
                                                    className="px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-amber-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {roles.map((r) => (
                                                        <option key={r.id} value={r.name}>{r.name}</option>
                                                    ))}
                                                </select>
                                            </td>

                                            <td className="py-3.5 px-5 align-middle text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenEdit(user)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                                        title="Edit user information"
                                                    >
                                                        <Edit2 className="size-3" />
                                                        <span>Edit</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setResettingUser(user);
                                                            setResetSecret('');
                                                            setErrorMessage('');
                                                        }}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 cursor-pointer"
                                                        title="Reset password or 4-digit PIN"
                                                    >
                                                        <KeyRound className="size-3" />
                                                        <span>Reset PIN</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSelf}
                                                        onClick={() => handleToggleStatus(user)}
                                                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                                            active
                                                                ? 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700'
                                                                : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                                        }`}
                                                        title={isSelf ? 'Cannot deactivate your own account' : active ? 'Deactivate account' : 'Activate account'}
                                                    >
                                                        <Power className="size-3" />
                                                        <span>{active ? 'Deactivate' : 'Activate'}</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Controls */}
                {filteredUsers.length > pageSize && (
                    <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
                        <span>
                            Page <strong className="text-slate-900">{safePage}</strong> of <strong className="text-slate-900">{totalPages}</strong>
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                            >
                                <ChevronLeft className="size-3.5" /> Prev
                            </button>
                            <button
                                type="button"
                                disabled={safePage >= totalPages}
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                            >
                                Next <ChevronRight className="size-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* MODAL: Create User Account */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 font-serif">Create User Account</h3>
                                <p className="text-xs text-slate-500 mt-1">Register a system user and assign one of the 4 parish roles.</p>
                            </div>
                            <button type="button" onClick={() => setShowAddModal(false)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                                <X className="size-4" />
                            </button>
                        </div>

                        {errorMessage && (
                            <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                                <AlertCircle className="size-4 shrink-0" />
                                <span>{errorMessage}</span>
                            </div>
                        )}

                        <form onSubmit={handleCreateUser} className="mt-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Maria Santos"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Email Address *</label>
                                <input
                                    type="email"
                                    placeholder="e.g. user@fatimaparish.ph"
                                    value={newEmail}
                                    onChange={(e) => setNewEmail(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Role *</label>
                                    <select
                                        value={newRole}
                                        onChange={(e) => setNewRole(e.target.value as 'super_admin' | 'staff' | 'servant' | 'parishioner')}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 cursor-pointer"
                                    >
                                        <option value="staff">Staff</option>
                                        <option value="super_admin">Super Admin</option>
                                        <option value="servant">Servant</option>
                                        <option value="parishioner">Parishioner</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">4-Digit Login PIN *</label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={4}
                                        placeholder="2026"
                                        value={newPin}
                                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                        required
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-mono font-bold tracking-widest text-slate-900"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Position / Title (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Parish Office Secretary"
                                    value={newTitle}
                                    onChange={(e) => setNewTitle(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900"
                                />
                            </div>
                            <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setShowAddModal(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                                    Cancel
                                </button>
                                <button type="submit" disabled={isSubmitting} className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer disabled:opacity-50">
                                    {isSubmitting ? 'Creating...' : 'Create Account'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: Edit User Information */}
            {editingUser && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 font-serif">Edit User Account</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Update user details and account status.</p>
                            </div>
                            <button type="button" onClick={() => setEditingUser(null)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                                <X className="size-4" />
                            </button>
                        </div>

                        {errorMessage && (
                            <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                                <AlertCircle className="size-4 shrink-0" />
                                <span>{errorMessage}</span>
                            </div>
                        )}

                        <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                                <input
                                    type="text"
                                    value={editName}
                                    onChange={(e) => setEditName(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Email Address *</label>
                                <input
                                    type="email"
                                    value={editEmail}
                                    onChange={(e) => setEditEmail(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Account Status</label>
                                    <select
                                        value={editStatus}
                                        disabled={String(editingUser.id) === String(activeUserId)}
                                        onChange={(e) => setEditStatus(e.target.value as 'active' | 'inactive')}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 disabled:opacity-50"
                                    >
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Title (Optional)</label>
                                    <input
                                        type="text"
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900"
                                    />
                                </div>
                            </div>
                            {['super_admin', 'staff'].includes(editingUser.role) && (
                                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                        Appointment Personnel Designation
                                    </div>
                                    {editingUser.role === 'super_admin' && (
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={editIsParishPriest}
                                                onChange={(e) => {
                                                    setEditIsParishPriest(e.target.checked);
                                                    if (e.target.checked) setEditCanHandleAppointments(true);
                                                }}
                                            />
                                            <span className="font-semibold text-slate-800">
                                                Designated Parish Priest (receives priest appointments)
                                            </span>
                                        </label>
                                    )}
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editCanHandleAppointments}
                                            onChange={(e) => setEditCanHandleAppointments(e.target.checked)}
                                        />
                                        <span className="font-semibold text-slate-700">
                                            Can be assigned parish appointments
                                        </span>
                                    </label>
                                </div>
                            )}
                            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setEditingUser(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                                    Cancel
                                </button>
                                <button type="submit" disabled={isSubmitting} className="rounded-xl bg-[#15284b] px-5 py-2 text-xs font-bold text-white hover:bg-[#1d396a] cursor-pointer disabled:opacity-50">
                                    {isSubmitting ? 'Saving...' : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: Reset Password / 4-Digit PIN */}
            {resettingUser && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 font-serif">Reset Password / PIN</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Set a new 4-digit PIN or password for <strong>{resettingUser.name}</strong>.</p>
                            </div>
                            <button type="button" onClick={() => setResettingUser(null)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                                <X className="size-4" />
                            </button>
                        </div>

                        {errorMessage && (
                            <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                                <AlertCircle className="size-4 shrink-0" />
                                <span>{errorMessage}</span>
                            </div>
                        )}

                        <form onSubmit={handleResetPassword} className="mt-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">New 4-Digit PIN or Password *</label>
                                <input
                                    type="password"
                                    required
                                    minLength={4}
                                    placeholder="Enter 4-digit PIN or new password"
                                    value={resetSecret}
                                    onChange={(e) => setResetSecret(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-mono text-slate-900"
                                />
                                <p className="text-[11px] text-slate-500 mt-1">
                                    Enter 4 digits to update both portal login and kiosk PIN, or enter a longer password for password-only login.
                                </p>
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setResettingUser(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                                    Cancel
                                </button>
                                <button type="submit" disabled={isSubmitting} className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-50">
                                    {isSubmitting ? 'Resetting...' : 'Reset Credentials'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
