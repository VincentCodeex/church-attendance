import React, { useState, useMemo } from 'react';
import {
    Key,
    Shield,
    Plus,
    Search,
    ChevronRight,
    ChevronDown,
    Filter,
    Check,
    X,
    Folder,
    Lock,
    SlidersHorizontal,
    Layers,
    AlertCircle,
} from 'lucide-react';
import { ParishPermission, ParishRole } from '@/types/parish';
import { apiCreatePermission, apiUpdateRolePermissions } from '@/lib/parish-api';
import { ParishState } from '@/lib/parish-store';

interface RbacPermissionsTableProps {
    permissionsList: ParishPermission[];
    roles: ParishRole[];
    state: ParishState;
    onStateChange: (newState: ParishState) => void;
}

export function RbacPermissionsTable({
    permissionsList,
    roles,
    state,
    onStateChange,
}: RbacPermissionsTableProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
    const [selectedGuard, setSelectedGuard] = useState<string>('all');
    const [selectedModule, setSelectedModule] = useState<string>('all');
    const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
    const [showAddPermissionModal, setShowAddPermissionModal] = useState(false);

    // Add Permission Form state
    const [newPermName, setNewPermName] = useState('');
    const [newPermCategory, setNewPermCategory] = useState('General');
    const [newPermModule, setNewPermModule] = useState('Sanctuary');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 10;

    // Manage roles for a single permission modal
    const [managingPerm, setManagingPerm] = useState<ParishPermission | null>(null);

    // Extract unique categories, modules, guards
    const allCategories = useMemo(() => {
        const set = new Set<string>();
        permissionsList.forEach((p) => {
            if (p.category) set.add(p.category);
        });
        return Array.from(set);
    }, [permissionsList]);

    const allModules = useMemo(() => {
        const set = new Set<string>();
        permissionsList.forEach((p) => {
            if (p.module) set.add(p.module);
        });
        return Array.from(set);
    }, [permissionsList]);

    // Filter permissions
    const filteredPermissions = useMemo(() => {
        return permissionsList.filter((p) => {
            const matchesSearch =
                p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (p.module && p.module.toLowerCase().includes(searchQuery.toLowerCase()));

            const matchesCategory =
                selectedCategories.length === 0 || selectedCategories.includes(p.category);

            const matchesGuard =
                selectedGuard === 'all' || p.guardName.toLowerCase() === selectedGuard.toLowerCase();

            const matchesModule =
                selectedModule === 'all' || p.module === selectedModule;

            return matchesSearch && matchesCategory && matchesGuard && matchesModule;
        });
    }, [permissionsList, searchQuery, selectedCategories, selectedGuard, selectedModule]);

    // Pagination slice
    const totalPages = Math.ceil(filteredPermissions.length / pageSize) || 1;
    const paginatedPermissions = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredPermissions.slice(start, start + pageSize);
    }, [filteredPermissions, currentPage]);

    const totalPermissions = permissionsList.length;
    const activeGuardsCount = 2; // web & api
    const totalCategoriesCount = allCategories.length;

    // Toggle Category in filter dropdown (matches Image 3)
    const toggleCategoryFilter = (cat: string) => {
        setSelectedCategories((prev) =>
            prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
        );
        setCurrentPage(1);
    };

    // Handle Create Permission
    const handleCreatePermission = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newPermName.trim()) {
            setErrorMessage('Please enter a permission name.');
            return;
        }

        setIsSubmitting(true);
        setErrorMessage('');
        try {
            const res = await apiCreatePermission({
                name: newPermName.trim(),
                category: newPermCategory,
                module: newPermModule,
            });
            if (res.state) {
                onStateChange(res.state);
            }
            setShowAddPermissionModal(false);
            setNewPermName('');
        } catch (err: unknown) {
            setErrorMessage((err as Error).message || 'Failed to create permission');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Toggle a role's access to this permission
    const handleToggleRoleForPermission = async (perm: ParishPermission, role: ParishRole) => {
        const hasPermission = role.permissions.includes(perm.name);
        const updatedPerms = hasPermission
            ? role.permissions.filter((p) => p !== perm.name)
            : [...role.permissions, perm.name];

        try {
            const res = await apiUpdateRolePermissions(role.id, updatedPerms);
            if (res.state) {
                onStateChange(res.state);
            }
        } catch (err: unknown) {
            alert((err as Error).message || 'Failed to update role');
        }
    };

    return (
        <div className="space-y-6">
            {/* Header & Breadcrumb (matching reference image 1) */}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <span>Dashboard</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span>Admin</span>
                    <ChevronRight className="size-3 text-slate-400" />
                    <span className="text-amber-600 font-bold">Permissions</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                    <div>
                        <span className="text-[10px] font-extrabold tracking-widest uppercase text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            PERMISSIONS MATRIX
                        </span>
                        <h2 className="text-2xl font-bold text-slate-900 font-serif mt-1">
                            Permissions
                        </h2>
                        <p className="text-xs text-slate-600">
                            Inspect, filter, and audit all granular capability tokens across church modules and roles.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowAddPermissionModal(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition-all cursor-pointer"
                        >
                            <Plus className="size-4 text-emerald-400" />
                            <span>Add Permission</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Top Stat Cards (matching reference image 1: TOTAL PERMISSIONS, ACTIVE GUARDS, CATEGORIES) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Total Permissions Card */}
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            TOTAL PERMISSIONS
                        </span>
                        <div className="size-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs">
                            <Key className="size-4" />
                        </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold text-slate-900 font-mono">
                        {totalPermissions}
                    </div>
                </div>

                {/* Active Guards Card */}
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            ACTIVE GUARDS
                        </span>
                        <div className="size-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                            <Shield className="size-4" />
                        </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold text-indigo-600 font-mono">
                        {activeGuardsCount}
                    </div>
                </div>

                {/* Categories Card */}
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            CATEGORIES
                        </span>
                        <div className="size-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xs">
                            <Layers className="size-4" />
                        </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold text-slate-900 font-mono">
                        {totalCategoriesCount}
                    </div>
                </div>
            </div>

            {/* Filter Bar (matching reference images 1, 2, 3: Search, Category, Guard, Module) */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs relative">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
                    {/* Search by name */}
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search permissions by name..."
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                    </div>

                    {/* Category Dropdown (matching reference image 3) */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                                selectedCategories.length > 0
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                            <span>Category</span>
                            {selectedCategories.length > 0 && (
                                <span className="size-4 rounded-full bg-emerald-600 text-white text-[9px] flex items-center justify-center font-bold">
                                    {selectedCategories.length}
                                </span>
                            )}
                            <ChevronDown className="size-3 text-slate-400" />
                        </button>

                        {categoryDropdownOpen && (
                            <div className="absolute left-0 mt-2 w-48 rounded-2xl bg-white p-2 shadow-xl border border-slate-200 z-30 animate-in fade-in zoom-in-95 duration-100">
                                <div className="text-[10px] font-extrabold uppercase text-slate-400 px-2 py-1">
                                    Category Filter
                                </div>
                                <div className="space-y-1 mt-1 max-h-48 overflow-y-auto">
                                    {allCategories.map((cat) => {
                                        const isChecked = selectedCategories.includes(cat);
                                        return (
                                            <button
                                                key={cat}
                                                type="button"
                                                onClick={() => toggleCategoryFilter(cat)}
                                                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer ${
                                                    isChecked
                                                        ? 'bg-emerald-50 text-emerald-900 font-semibold'
                                                        : 'text-slate-700 hover:bg-slate-50'
                                                }`}
                                            >
                                                <span>{cat}</span>
                                                {isChecked && <Check className="size-3 text-emerald-600" />}
                                            </button>
                                        );
                                    })}
                                </div>
                                {selectedCategories.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedCategories([]);
                                            setCategoryDropdownOpen(false);
                                        }}
                                        className="w-full text-center text-[10px] font-bold text-rose-600 hover:text-rose-700 pt-2 border-t border-slate-100 mt-1 cursor-pointer"
                                    >
                                        Reset Categories
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Guard Dropdown */}
                    <select
                        value={selectedGuard}
                        onChange={(e) => {
                            setSelectedGuard(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
                    >
                        <option value="all">Guard: All</option>
                        <option value="web">web</option>
                        <option value="api">api</option>
                    </select>

                    {/* Module Dropdown */}
                    <select
                        value={selectedModule}
                        onChange={(e) => {
                            setSelectedModule(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
                    >
                        <option value="all">Module: All</option>
                        {allModules.map((mod) => (
                            <option key={mod} value={mod}>
                                {mod}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="text-xs text-slate-500 font-medium">
                    Showing <strong className="text-slate-900">{filteredPermissions.length}</strong> permissions
                </div>
            </div>

            {/* Permissions Table (matching reference image 1 & 2) */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="py-3.5 px-5">PERMISSION</th>
                                <th className="py-3.5 px-5">MODULE</th>
                                <th className="py-3.5 px-5">ROLES</th>
                                <th className="py-3.5 px-5 text-right">ACTIONS</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                            {paginatedPermissions.map((perm) => (
                                <tr key={perm.id} className="hover:bg-slate-50/60 transition-colors">
                                    {/* PERMISSION COLUMN (Name + Category tag + Guard badge) */}
                                    <td className="py-4 px-5 align-middle whitespace-nowrap">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-slate-900 font-mono text-xs">
                                                {perm.name}
                                            </span>
                                            {perm.category && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                                    {perm.category}
                                                </span>
                                            )}
                                            <span className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-indigo-50 text-indigo-600 border border-indigo-200">
                                                {perm.guardName}
                                            </span>
                                        </div>
                                    </td>

                                    {/* MODULE COLUMN */}
                                    <td className="py-4 px-5 align-middle whitespace-nowrap">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200">
                                            <Folder className="size-3 text-slate-400" />
                                            {perm.module || 'No module'}
                                        </span>
                                    </td>

                                    {/* ROLES COLUMN (Chips matching reference image 1) */}
                                    <td className="py-4 px-5 align-middle">
                                        <div className="flex flex-wrap gap-1.5">
                                            {perm.roles.map((roleName) => (
                                                <span
                                                    key={roleName}
                                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                                        roleName === 'super_admin'
                                                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                            : roleName === 'admin'
                                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                                    }`}
                                                >
                                                    {roleName}
                                                </span>
                                            ))}
                                            {perm.roles.length === 0 && (
                                                <span className="text-[11px] text-slate-400 italic">
                                                    No roles
                                                </span>
                                            )}
                                        </div>
                                    </td>

                                    {/* ACTIONS COLUMN */}
                                    <td className="py-4 px-5 align-middle text-right whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => setManagingPerm(perm)}
                                            className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                                            title="Manage Roles for this Permission"
                                        >
                                            <SlidersHorizontal className="size-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Controls (matching reference image 1: 1 - 10 of 63, 1 2 3 > >>) */}
                <div className="flex flex-col sm:flex-row items-center justify-between p-4 border-t border-slate-200 text-xs text-slate-500 gap-3">
                    <div>
                        {filteredPermissions.length > 0 ? (
                            <>
                                {(currentPage - 1) * pageSize + 1} -{' '}
                                {Math.min(currentPage * pageSize, filteredPermissions.length)} of{' '}
                                <strong className="text-slate-900">{filteredPermissions.length}</strong>
                            </>
                        ) : (
                            '0 results'
                        )}
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage(1)}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &laquo;
                        </button>
                        <button
                            type="button"
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &lsaquo;
                        </button>

                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                            <button
                                key={pg}
                                type="button"
                                onClick={() => setCurrentPage(pg)}
                                className={`size-7 rounded-md font-bold text-xs cursor-pointer ${
                                    currentPage === pg
                                        ? 'bg-slate-900 text-white'
                                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {pg}
                            </button>
                        ))}

                        <button
                            type="button"
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &rsaquo;
                        </button>
                        <button
                            type="button"
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage(totalPages)}
                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                            &raquo;
                        </button>
                    </div>
                </div>
            </div>

            {/* =========================================================================
                MODAL: Add Permission
               ========================================================================= */}
            {showAddPermissionModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 font-serif">
                                    Add Permission
                                </h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    Define a new capability key for the parish system.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAddPermissionModal(false)}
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

                        <form onSubmit={handleCreatePermission} className="mt-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Permission Name
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. view-financial-offerings"
                                    value={newPermName}
                                    onChange={(e) => setNewPermName(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                                />
                                <span className="text-[10px] text-slate-400 mt-1 block">
                                    Lowercase with dashes (e.g. print-parish-bulletin).
                                </span>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Category
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Finance, Liturgy, Reports"
                                    value={newPermCategory}
                                    onChange={(e) => setNewPermCategory(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Module
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Financial Logs"
                                    value={newPermModule}
                                    onChange={(e) => setNewPermModule(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>

                            <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowAddPermissionModal(false)}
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
                MODAL: Quick Role Assignment for Permission
               ========================================================================= */}
            {managingPerm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 font-serif">
                                    Roles with <span className="font-mono text-emerald-600">{managingPerm.name}</span>
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Toggle which roles are permitted to perform this action.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setManagingPerm(null)}
                                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-2 max-h-60 overflow-y-auto">
                            {roles.map((role) => {
                                const hasPermission = role.permissions.includes(managingPerm.name);
                                const isSuperAdmin = role.name === 'super_admin';

                                return (
                                    <div
                                        key={role.id}
                                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                                    >
                                        <div>
                                            <div className="text-xs font-bold text-slate-900 font-mono flex items-center gap-1.5">
                                                {role.name}
                                                {isSuperAdmin && (
                                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold">
                                                        Master
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-slate-500">
                                                {hasPermission ? 'Granted access' : 'No access'}
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            disabled={isSuperAdmin}
                                            onClick={() => handleToggleRoleForPermission(managingPerm, role)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                                hasPermission
                                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                                            }`}
                                        >
                                            {hasPermission ? 'Enabled' : 'Disabled'}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="mt-5 flex justify-end pt-3 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setManagingPerm(null)}
                                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
