import React, { useState } from 'react';
import {
    Shield,
    ShieldCheck,
    Key,
    Plus,
    Search,
    Edit2,
    Trash2,
    Check,
    X,
    ChevronRight,
    Lock,
    Users,
    AlertCircle,
} from 'lucide-react';
import { ParishRole, ParishPermission, LiturgicalSeason } from '@/types/parish';
import { apiCreateRole, apiUpdateRolePermissions, apiDeleteRole } from '@/lib/parish-api';
import { ParishState } from '@/lib/parish-store';

interface RbacRolesMatrixProps {
    roles: ParishRole[];
    permissionsList: ParishPermission[];
    state: ParishState;
    onStateChange: (newState: ParishState) => void;
    season?: LiturgicalSeason;
}

export function RbacRolesMatrix({
    roles,
    permissionsList,
    state,
    onStateChange,
}: RbacRolesMatrixProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [showAddRoleModal, setShowAddRoleModal] = useState(false);
    const [newRoleName, setNewRoleName] = useState('');
    const [newRolePermissions, setNewRolePermissions] = useState<string[]>([]);
    const [editingRole, setEditingRole] = useState<ParishRole | null>(null);
    const [editPermissions, setEditPermissions] = useState<string[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [expandedRoleIds, setExpandedRoleIds] = useState<number[]>([]);

    // Filter roles
    const filteredRoles = roles.filter((r) =>
        r.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Summary stats (matching reference image 4)
    const totalRoles = roles.length;
    const totalPermissions = permissionsList.length;
    const protectedCount = roles.filter((r) => r.isProtected).length;

    // Group permissions by category for the modal selectors
    const permissionsByCategory = permissionsList.reduce<Record<string, ParishPermission[]>>(
        (acc, p) => {
            const cat = p.category || 'General';
            if (!acc[cat]) acc[cat] = [];
            acc[cat].push(p);
            return acc;
        },
        {}
    );

    const toggleExpandRole = (id: number) => {
        setExpandedRoleIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    // Open Add Role Modal
    const handleOpenAddModal = () => {
        setNewRoleName('');
        setNewRolePermissions([]);
        setErrorMessage('');
        setShowAddRoleModal(true);
    };

    // Open Edit Permissions Modal
    const handleOpenEditModal = (role: ParishRole) => {
        setEditingRole(role);
        setEditPermissions([...role.permissions]);
        setErrorMessage('');
    };

    // Toggle permission for Add modal
    const handleToggleNewPermission = (permName: string) => {
        setNewRolePermissions((prev) =>
            prev.includes(permName)
                ? prev.filter((p) => p !== permName)
                : [...prev, permName]
        );
    };

    // Toggle permission for Edit modal
    const handleToggleEditPermission = (permName: string) => {
        setEditPermissions((prev) =>
            prev.includes(permName)
                ? prev.filter((p) => p !== permName)
                : [...prev, permName]
        );
    };

    // Select/Deselect category in Edit modal
    const handleToggleCategory = (categoryName: string, perms: ParishPermission[]) => {
        const catPermNames = perms.map((p) => p.name);
        const allSelected = catPermNames.every((name) => editPermissions.includes(name));
        if (allSelected) {
            setEditPermissions((prev) => prev.filter((name) => !catPermNames.includes(name)));
        } else {
            const toAdd = catPermNames.filter((name) => !editPermissions.includes(name));
            setEditPermissions((prev) => [...prev, ...toAdd]);
        }
    };

    // Submit Add Role
    const handleCreateRole = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newRoleName.trim()) {
            setErrorMessage('Please enter a valid role name.');
            return;
        }

        setIsSubmitting(true);
        setErrorMessage('');
        try {
            const res = await apiCreateRole(newRoleName.trim(), newRolePermissions);
            if (res.state) {
                onStateChange(res.state);
            }
            setShowAddRoleModal(false);
            setNewRoleName('');
            setNewRolePermissions([]);
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to create role');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Submit Edit Permissions
    const handleSaveRolePermissions = async () => {
        if (!editingRole) return;
        setIsSubmitting(true);
        setErrorMessage('');
        try {
            const res = await apiUpdateRolePermissions(editingRole.id, editPermissions);
            if (res.state) {
                onStateChange(res.state);
            }
            setEditingRole(null);
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to update permissions');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Delete Role
    const handleDeleteRole = async (role: ParishRole) => {
        if (role.isProtected) return;
        if (!confirm(`Are you sure you want to delete the role '${role.name}'? Any assigned users will revert to parishioner.`)) {
            return;
        }

        try {
            const res = await apiDeleteRole(role.id);
            if (res.state) {
                onStateChange(res.state);
            }
        } catch (err: unknown) {
            alert((err as Error).message || 'Failed to delete role');
        }
    };

    return (
        <div className="space-y-6">
            {/* Breadcrumb & Subtitle (matching reference image 4) */}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <span>Dashboard</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span>Admin</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span className="text-amber-600 font-bold">Roles</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                    <div>
                        <span className="text-[10px] font-extrabold tracking-widest uppercase text-indigo-600 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                            ROLE MATRIX
                        </span>
                        <h2 className="text-2xl font-bold text-slate-900 font-serif mt-1">
                            Roles
                        </h2>
                        <p className="text-xs text-slate-600">
                            Shape permission bundles with a clearer, more reviewable view of who can do what in the parish system.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleOpenAddModal}
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition-all cursor-pointer self-start sm:self-auto"
                    >
                        <Plus className="size-4 text-amber-400" />
                        <span>Add Role</span>
                    </button>
                </div>
            </div>

            {/* Top Stat Cards (matching reference image 4: TOTAL ROLES, PERMISSIONS, PROTECTED) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Total Roles Card */}
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            TOTAL ROLES
                        </span>
                        <div className="size-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                            <Shield className="size-4" />
                        </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold text-slate-900 font-mono">
                        {totalRoles}
                    </div>
                </div>

                {/* Total Permissions Card */}
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            PERMISSIONS
                        </span>
                        <div className="size-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs">
                            <Key className="size-4" />
                        </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold text-slate-900 font-mono">
                        {totalPermissions}
                    </div>
                </div>

                {/* Protected Roles Card */}
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            PROTECTED
                        </span>
                        <div className="size-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xs">
                            <Lock className="size-4" />
                        </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold text-amber-600 font-mono">
                        {protectedCount}
                    </div>
                </div>
            </div>

            {/* Filter / Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="relative w-full sm:w-80">
                    <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search roles by name"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
                <div className="text-xs text-slate-500 font-medium">
                    Showing <strong className="text-slate-900">{filteredRoles.length}</strong> of {totalRoles} roles
                </div>
            </div>

            {/* Roles Table (matching reference image 4) */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="py-3.5 px-5">ROLE</th>
                                <th className="py-3.5 px-5">PERMISSIONS</th>
                                <th className="py-3.5 px-5 text-right">ACTIONS</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                            {filteredRoles.map((role) => {
                                const isExpanded = expandedRoleIds.includes(role.id);
                                const maxVisible = 3;
                                const hasMore = role.permissions.length > maxVisible;
                                const displayedPerms = isExpanded
                                    ? role.permissions
                                    : role.permissions.slice(0, maxVisible);
                                const remainingCount = role.permissions.length - maxVisible;

                                return (
                                    <tr
                                        key={role.id}
                                        className="hover:bg-slate-50/60 transition-colors"
                                    >
                                        {/* ROLE COLUMN */}
                                        <td className="py-4 px-5 align-top whitespace-nowrap">
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-slate-900 font-mono text-xs">
                                                    {role.name}
                                                </span>
                                                {role.isProtected && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                                        <Lock className="size-2.5" />
                                                        Protected
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                                                <Users className="size-3" />
                                                <span>{role.usersCount} user{role.usersCount === 1 ? '' : 's'} assigned</span>
                                            </div>
                                        </td>

                                        {/* PERMISSIONS COLUMN (Chips + expandable "+X more") */}
                                        <td className="py-4 px-5 align-top">
                                            <div className="flex flex-wrap gap-1.5 max-w-2xl">
                                                {displayedPerms.map((perm) => (
                                                    <span
                                                        key={perm}
                                                        className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                                                    >
                                                        {perm}
                                                    </span>
                                                ))}

                                                {hasMore && !isExpanded && (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleExpandRole(role.id)}
                                                        className="inline-flex items-center px-2 py-1 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
                                                    >
                                                        +{remainingCount} more
                                                    </button>
                                                )}

                                                {isExpanded && hasMore && (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleExpandRole(role.id)}
                                                        className="inline-flex items-center px-2 py-1 rounded-md text-[11px] font-bold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer"
                                                    >
                                                        Show less
                                                    </button>
                                                )}

                                                {role.permissions.length === 0 && (
                                                    <span className="text-slate-400 italic text-xs">
                                                        No permissions assigned
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* ACTIONS COLUMN */}
                                        <td className="py-4 px-5 align-top text-right whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditModal(role)}
                                                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 border border-indigo-200 transition-all cursor-pointer"
                                                    title="Configure Permissions"
                                                >
                                                    <Edit2 className="size-3" />
                                                    <span>Permissions</span>
                                                </button>

                                                {!role.isProtected && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteRole(role)}
                                                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-all cursor-pointer"
                                                        title="Delete Role"
                                                    >
                                                        <Trash2 className="size-3" />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* =========================================================================
                MODAL: Add Role (Replicating Image 5 exactly)
               ========================================================================= */}
            {showAddRoleModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
                        {/* Header */}
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 font-serif">
                                    Add Role
                                </h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    Group permissions into purpose-built access levels that are easier to assign and audit.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAddRoleModal(false)}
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

                        {/* Form */}
                        <form onSubmit={handleCreateRole} className="mt-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Role name
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. support_manager"
                                    value={newRoleName}
                                    onChange={(e) => setNewRoleName(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                />
                                <span className="text-[10px] text-slate-400 mt-1 block">
                                    Use lowercase with underscores (e.g. sacristan_head, zone_coordinator).
                                </span>
                            </div>

                            {/* Permissions Selector */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-bold text-slate-700">
                                        Permissions
                                    </label>
                                    <span className="text-[11px] font-bold text-indigo-600">
                                        {newRolePermissions.length} selected
                                    </span>
                                </div>

                                <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-3">
                                    {Object.entries(permissionsByCategory).map(([category, perms]) => (
                                        <div key={category} className="space-y-1.5">
                                            <div className="text-[11px] font-extrabold uppercase text-slate-500 px-1">
                                                {category}
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                {perms.map((p) => {
                                                    const isChecked = newRolePermissions.includes(p.name);
                                                    return (
                                                        <button
                                                            key={p.id}
                                                            type="button"
                                                            onClick={() => handleToggleNewPermission(p.name)}
                                                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer border ${
                                                                isChecked
                                                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-semibold'
                                                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                                            }`}
                                                        >
                                                            <span className="truncate">{p.name}</span>
                                                            {isChecked ? (
                                                                <Check className="size-3.5 text-indigo-600 shrink-0 ml-1" />
                                                            ) : null}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Modal Footer (Cancel / Create buttons) */}
                            <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowAddRoleModal(false)}
                                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? 'Creating...' : 'Create'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* =========================================================================
                MODAL: Edit Role Permissions
               ========================================================================= */}
            {editingRole && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                    <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
                        {/* Header */}
                        <div className="flex items-start justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-bold text-slate-900 font-serif">
                                        Configure Permissions: <span className="font-mono text-indigo-600">{editingRole.name}</span>
                                    </h3>
                                    {editingRole.isProtected && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                            Master Role
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                    Select which system features and sidebar navigation items users with this role can access.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingRole(null)}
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

                        {/* Checklist grouped by category */}
                        <div className="mt-5 max-h-96 overflow-y-auto pr-1 space-y-4">
                            {Object.entries(permissionsByCategory).map(([category, perms]) => {
                                const allInCatSelected = perms.every((p) => editPermissions.includes(p.name));
                                return (
                                    <div key={category} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3">
                                        <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2.5">
                                            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                                {category}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleCategory(category, perms)}
                                                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                            >
                                                {allInCatSelected ? 'Deselect All' : 'Select All'}
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {perms.map((p) => {
                                                const isSelected = editPermissions.includes(p.name);
                                                return (
                                                    <label
                                                        key={p.id}
                                                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                                                            isSelected
                                                                ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950 font-semibold'
                                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={isSelected}
                                                            onChange={() => handleToggleEditPermission(p.name)}
                                                            className="size-4 rounded text-indigo-600 focus:ring-indigo-500 mt-0.5"
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-mono truncate">{p.name}</div>
                                                            <div className="text-[10px] text-slate-500">{p.module}</div>
                                                        </div>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Modal Footer */}
                        <div className="mt-6 flex items-center justify-between pt-3 border-t border-slate-100">
                            <span className="text-xs font-medium text-slate-500">
                                <strong className="text-indigo-600 font-bold">{editPermissions.length}</strong> permissions assigned
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditingRole(null)}
                                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveRolePermissions}
                                    disabled={isSubmitting}
                                    className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? 'Saving...' : 'Save Permissions'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
