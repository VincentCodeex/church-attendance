import React, { useState } from 'react';
import { Shield, Key } from 'lucide-react';
import { LiturgicalSeason, ParishPermission, ParishRole } from '@/types/parish';
import { ParishState } from '@/lib/parish-store';
import { RbacRolesMatrix } from '@/components/parish/rbac-roles-matrix';
import { RbacPermissionsTable } from '@/components/parish/rbac-permissions-table';

interface RbacRolesPermissionsProps {
    roles: ParishRole[];
    permissionsList: ParishPermission[];
    state: ParishState;
    onStateChange: (newState: ParishState) => void;
    season?: LiturgicalSeason;
    canViewRoles: boolean;
    canViewPermissions: boolean;
    defaultTab?: 'roles' | 'permissions';
}

export function RbacRolesPermissions({
    roles,
    permissionsList,
    state,
    onStateChange,
    season,
    canViewRoles,
    canViewPermissions,
    defaultTab = 'roles',
}: RbacRolesPermissionsProps) {
    const initialTab = defaultTab === 'permissions' && canViewPermissions
        ? 'permissions'
        : canViewRoles
        ? 'roles'
        : 'permissions';

    const [activeTab, setActiveTab] = useState<'roles' | 'permissions'>(initialTab);

    return (
        <div className="space-y-5">
            {canViewRoles && canViewPermissions && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                    <button
                        type="button"
                        onClick={() => setActiveTab('roles')}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                            activeTab === 'roles'
                                ? 'bg-[#15284b] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Shield className="size-3.5" />
                        <span>Roles ({roles.length})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('permissions')}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                            activeTab === 'permissions'
                                ? 'bg-[#15284b] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Key className="size-3.5" />
                        <span>Permissions ({permissionsList.length})</span>
                    </button>
                </div>
            )}

            {activeTab === 'roles' && canViewRoles ? (
                <RbacRolesMatrix
                    roles={roles}
                    permissionsList={permissionsList}
                    state={state}
                    onStateChange={onStateChange}
                    season={season}
                />
            ) : canViewPermissions ? (
                <RbacPermissionsTable
                    permissionsList={permissionsList}
                    roles={roles}
                    state={state}
                    onStateChange={onStateChange}
                />
            ) : null}
        </div>
    );
}
