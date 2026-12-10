import React, { useState } from 'react';
import {
    BadgeCheck,
    Download,
    IdCard,
    Mail,
    MapPin,
    Phone,
    Plus,
    Printer,
    Search,
    Shield,
    ShieldCheck,
    ShieldAlert,
    UserCheck,
    UserPlus,
    Users,
    X,
    Edit2,
    Trash2,
    Archive,
    RotateCcw,
    AlertCircle,
    Check,
    CheckCircle2,
    AlertTriangle,
    Clock,
    Send,
    RefreshCw,
    MailCheck,
    ExternalLink,
    Copy,
    Upload,
    Eye,
    Home,
    Calendar,
    SlidersHorizontal,
    ChevronDown,
} from 'lucide-react';
import { ParishCrest } from '@/components/parish/parish-crest';
import { PaginationBar } from '@/components/parish/pagination-bar';
import {
    isValidDob,
    isValidGmail,
    isValidPersonName,
    isValidPhPhone,
    isValidPin,
    sanitizeDigits,
    sanitizePersonName,
    todayIsoDate,
} from '@/lib/validation';
import { MinistryType, PARISH_ZONES_AND_GKKS, Parishioner, ZoneType } from '@/types/parish';
import { apiResendVerification, apiCorrectEmail, apiGetVerificationStatus, apiVerifyCode, apiImportParishionersCsv } from '@/lib/parish-api';

interface MembersDatabaseProps {
    parishioners: Parishioner[];
    onAddParishioner: (newMember: Parishioner) => Promise<{
        success?: boolean;
        parishioner?: Parishioner;
        verification_status?: string;
        verification_message?: string;
        verification_error?: string | null;
    } | void> | void;
    onUpdateParishioner: (updated: Parishioner) => void;
    onDeleteParishioner?: (id: string) => void;
    onArchiveParishioner?: (id: string) => void;
    onRestoreParishioner?: (id: string) => void;
    userPermissions?: string[];
    isSuperAdmin?: boolean;
    canCreateParishioner?: boolean;
    canEditParishioner?: boolean;
    canDeleteParishioner?: boolean;
    canArchiveParishioner?: boolean;
    canRestoreParishioner?: boolean;
    canViewParishioners?: boolean;
    onRefreshState?: () => void;
}

export const MembersDatabase: React.FC<MembersDatabaseProps> = ({
    parishioners,
    onAddParishioner,
    onUpdateParishioner,
    onDeleteParishioner,
    onArchiveParishioner,
    onRestoreParishioner,
    userPermissions = [],
    isSuperAdmin = false,
    canCreateParishioner,
    canEditParishioner,
    canDeleteParishioner,
    canArchiveParishioner,
    canRestoreParishioner,
    canViewParishioners,
    onRefreshState,
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedZone, setSelectedZone] = useState<string>('All');
    const [selectedGkk, setSelectedGkk] = useState<string>('All');
    const [selectedMinistry, setSelectedMinistry] = useState<string>('All');
    const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Archived'>('All');
    const [barangayFilter, setBarangayFilter] = useState<string>('All');
    const [ageGroupFilter, setAgeGroupFilter] = useState<string>('All');
    const [genderFilter, setGenderFilter] = useState<string>('All');
    const [membershipStatusFilter, setMembershipStatusFilter] = useState<string>('All');
    const [viewingIdCard, setViewingIdCard] = useState<Parishioner | null>(null);
    const [viewingProfile, setViewingProfile] = useState<Parishioner | null>(null);
    const [showImportModal, setShowImportModal] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [isImporting, setIsImporting] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [editingMember, setEditingMember] = useState<Parishioner | null>(null);
    const [editFormError, setEditFormError] = useState<string | null>(null);
    const [deletingMember, setDeletingMember] = useState<Parishioner | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [showFilters, setShowFilters] = useState(false);
    const [showOptionalProfile, setShowOptionalProfile] = useState(false);
    const pageSize = 10;

    // Permissions check
    const canRegister =
        canCreateParishioner !== undefined
            ? canCreateParishioner
            : (isSuperAdmin || userPermissions.includes('create-parishioner') || userPermissions.includes('create members'));
    const canEdit =
        canEditParishioner !== undefined
            ? canEditParishioner
            : (isSuperAdmin || userPermissions.includes('edit-parishioner') || userPermissions.includes('edit members'));
    const canDelete =
        canDeleteParishioner !== undefined
            ? canDeleteParishioner
            : (isSuperAdmin || userPermissions.includes('delete-parishioner') || userPermissions.includes('delete members'));
    const canArchive =
        canArchiveParishioner !== undefined
            ? canArchiveParishioner
            : (isSuperAdmin || userPermissions.includes('archive members') || userPermissions.includes('delete-parishioner') || userPermissions.includes('delete members'));
    const canRestore =
        canRestoreParishioner !== undefined
            ? canRestoreParishioner
            : (isSuperAdmin || userPermissions.includes('restore members') || userPermissions.includes('create-parishioner') || userPermissions.includes('create members'));
    const canPrintPass =
        isSuperAdmin ||
        userPermissions.includes('print-parishioner-pass') ||
        userPermissions.includes('view-parishioners-database') ||
        canRegister ||
        canEdit;

    // Zones
    const zones: ZoneType[] = ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5'];

    // New Member Form State
    const [newName, setNewName] = useState('');
    const [newZone, setNewZone] = useState<ZoneType>('Zone 1');
    const [newGkk, setNewGkk] = useState<string>(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
    const [newMinistry, setNewMinistry] = useState<MinistryType>('None');
    const [newEmail, setNewEmail] = useState('');
    const [newPhone, setNewPhone] = useState('');
    const [newPin, setNewPin] = useState('');
    const [newDob, setNewDob] = useState('');
    const [newGender, setNewGender] = useState('');
    const [newCivilStatus, setNewCivilStatus] = useState('');
    const [newBarangay, setNewBarangay] = useState('');
    const [newAddress, setNewAddress] = useState('');
    const [newMembershipStatus, setNewMembershipStatus] = useState('Active');
    const [newPrivacyConsent, setNewPrivacyConsent] = useState(true);
    const [formError, setFormError] = useState<string | null>(null);
    const [isCreatingMember, setIsCreatingMember] = useState(false);

    // Edit Member Form State
    const [editName, setEditName] = useState('');
    const [editZone, setEditZone] = useState<ZoneType>('Zone 1');
    const [editGkk, setEditGkk] = useState('');
    const [editMinistry, setEditMinistry] = useState<MinistryType>('None');
    const [editEmail, setEditEmail] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editPin, setEditPin] = useState('');
    const [editDob, setEditDob] = useState('');
    const [editGender, setEditGender] = useState('');
    const [editCivilStatus, setEditCivilStatus] = useState('');
    const [editBarangay, setEditBarangay] = useState('');
    const [editAddress, setEditAddress] = useState('');
    const [editMembershipStatus, setEditMembershipStatus] = useState('Active');

    // Email Verification Handlers & State
    const [statusMember, setStatusMember] = useState<Parishioner | null>(null);
    const [correctingMember, setCorrectingMember] = useState<Parishioner | null>(null);
    const [correctedEmailInput, setCorrectedEmailInput] = useState('');
    const [correctEmailError, setCorrectEmailError] = useState<string | null>(null);
    const [isCorrecting, setIsCorrecting] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
    const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
    const [isDirectVerifying, setIsDirectVerifying] = useState(false);
    const [copiedCode, setCopiedCode] = useState(false);

    const handleCopyCode = (code: string) => {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(code);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
    };

    const handleDirectVerify = async (p: Parishioner) => {
        setIsDirectVerifying(true);
        try {
            const codeToVerify = p.emailVerificationToken || '';
            const res = await apiVerifyCode(codeToVerify, p.id, p.email);
            if (res.success) {
                const nowIso = new Date().toISOString();
                const updated: Parishioner = {
                    ...p,
                    emailVerificationStatus: 'verified',
                    emailVerifiedAt: nowIso,
                    emailVerifiedAddress: p.email,
                    emailVerificationToken: undefined,
                    emailDeliveryError: undefined,
                    emailDeliveryFailedAt: undefined,
                };
                onUpdateParishioner(updated);
                if (statusMember && statusMember.id === p.id) {
                    setStatusMember(updated);
                }
                setBannerMessage({
                    type: 'success',
                    text: `Email ownership for ${p.name} (${p.email}) verified successfully!`,
                });
            } else {
                setBannerMessage({
                    type: 'error',
                    text: res.message || 'Verification could not be completed.',
                });
            }
        } catch (err: any) {
            setBannerMessage({
                type: 'error',
                text: err.message || 'Direct verification failed.',
            });
        } finally {
            setIsDirectVerifying(false);
        }
    };

    const isVerificationExpired = (p: Parishioner): boolean => {
        if (p.emailVerificationStatus === 'verified') return false;
        if (p.emailVerificationStatus === 'expired') return true;
        if (!p.emailVerificationSentAt) return false;
        const sentDate = new Date(p.emailVerificationSentAt).getTime();
        const now = Date.now();
        const fortyEightHours = 48 * 60 * 60 * 1000;
        return (now - sentDate) > fortyEightHours;
    };

    const handleOpenStatusModal = (p: Parishioner) => {
        setStatusMember(p);
    };

    const handleOpenCorrectModal = (p: Parishioner) => {
        setCorrectingMember(p);
        setCorrectedEmailInput(p.email || '');
        setCorrectEmailError(null);
    };

    const handleResendVerification = async (p: Parishioner) => {
        setActionLoadingId(p.id);
        try {
            const res = await apiResendVerification(p.id);
            if (res.parishioner) {
                const updated: Parishioner = {
                    ...p,
                    ...res.parishioner,
                    emailVerificationStatus: (res.parishioner.emailVerificationStatus as any) || 'pending',
                    emailVerificationSentAt: res.parishioner.emailVerificationSentAt || new Date().toISOString(),
                };
                onUpdateParishioner(updated);
                if (statusMember && statusMember.id === p.id) {
                    setStatusMember(updated);
                }
            }
            setBannerMessage({
                type: res.status === 'delivery_failed' ? 'error' : 'success',
                text: res.message || `Verification link sent to ${p.email}`,
            });
        } catch (err: any) {
            setBannerMessage({
                type: 'error',
                text: err.message || 'Failed to resend verification email.',
            });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleSubmitCorrectEmail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!correctingMember) return;
        setCorrectEmailError(null);

        const clean = correctedEmailInput.trim().toLowerCase();
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i;
        if (!clean || !emailRegex.test(clean)) {
            setCorrectEmailError('Please enter a valid, complete email address.');
            return;
        }

        setIsCorrecting(true);
        try {
            const res = await apiCorrectEmail(correctingMember.id, clean);
            const updated: Parishioner = {
                ...correctingMember,
                email: clean,
                emailVerificationStatus: (res.parishioner?.emailVerificationStatus as any) || 'pending',
                emailVerificationSentAt: res.parishioner?.emailVerificationSentAt || new Date().toISOString(),
                emailDeliveryFailedAt: undefined,
                emailDeliveryError: undefined,
                emailVerifiedAt: undefined,
                emailVerifiedAddress: undefined,
            };
            onUpdateParishioner(updated);
            if (statusMember && statusMember.id === correctingMember.id) {
                setStatusMember(updated);
            }
            setCorrectingMember(null);
            setBannerMessage({
                type: res.status === 'delivery_failed' ? 'error' : 'success',
                text: res.message || `Email corrected to ${clean} and verification email sent.`,
            });
        } catch (err: any) {
            setCorrectEmailError(err.message || 'Failed to update email address.');
        } finally {
            setIsCorrecting(false);
        }
    };

    const renderVerificationBadge = (p: Parishioner) => {
        const isExpired = isVerificationExpired(p);
        const status = p.emailVerificationStatus || 'pending';

        if (status === 'verified') {
            return (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <CheckCircle2 className="size-3 text-emerald-600 shrink-0" />
                    <span>Verified</span>
                </span>
            );
        }

        if (status === 'delivery_failed') {
            return (
                <span
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200"
                    title={p.emailDeliveryError || 'SMTP delivery rejected or unreachable'}
                >
                    <AlertTriangle className="size-3 text-rose-600 shrink-0" />
                    <span>Delivery Failed</span>
                </span>
            );
        }

        if (isExpired || status === 'expired') {
            return (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-300">
                    <Clock className="size-3 text-slate-500 shrink-0" />
                    <span>Expired</span>
                </span>
            );
        }

        return (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-300">
                <Clock className="size-3 text-amber-600 shrink-0" />
                <span>Pending Verification</span>
            </span>
        );
    };

    const ministries: MinistryType[] = [
        'None',
        'Altar Server',
        'Choir',
        'Lector & Commentator',
        'LML',
        'Lourdes',
        'Usher',
        'Sound & Media AV',
        'SocCom',
        'Pianist & Organist',
    ];

    const availableBarangays = Array.from(
        new Set(parishioners.map((p) => p.barangay).filter((b): b is string => Boolean(b && b.trim())))
    ).sort();

    const computeAge = (dob?: string | null): number | null => {
        if (!dob) return null;
        const birth = new Date(dob);
        if (Number.isNaN(birth.getTime())) return null;
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
        return age;
    };

    const matchesAgeGroup = (dob: string | null | undefined, group: string): boolean => {
        if (group === 'All') return true;
        const age = computeAge(dob);
        if (age === null) return group === 'Unspecified';
        if (group === 'Children (0-12)') return age <= 12;
        if (group === 'Youth (13-24)') return age >= 13 && age <= 24;
        if (group === 'Young Adults (25-39)') return age >= 25 && age <= 39;
        if (group === 'Adults (40-59)') return age >= 40 && age <= 59;
        if (group === 'Seniors (60+)') return age >= 60;
        return true;
    };

    const handleImportCsv = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!importFile) return;
        setIsImporting(true);
        try {
            const res = await apiImportParishionersCsv(importFile);
            setShowImportModal(false);
            setImportFile(null);
            setBannerMessage({
                type: 'success',
                text: res.message || `Imported ${res.imported} parishioners (${res.skipped} skipped).`,
            });
            if (onRefreshState) onRefreshState();
        } catch (err: any) {
            setBannerMessage({
                type: 'error',
                text: err?.message || 'Unable to import CSV file. Please check the file format.',
            });
        } finally {
            setIsImporting(false);
        }
    };

    const handleZoneChange = (zone: ZoneType) => {
        setNewZone(zone);
        const gkksForZone = PARISH_ZONES_AND_GKKS[zone] || [];
        if (gkksForZone.length > 0) {
            setNewGkk(gkksForZone[0]);
        }
    };

    const handleOpenAddModal = () => {
        setFormError(null);
        setNewName('');
        setNewPin('');
        setNewEmail('');
        setNewPhone('');
        setNewZone('Zone 1');
        setNewGkk(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
        setNewMinistry('None');
        setNewDob('');
        setNewGender('');
        setNewCivilStatus('');
        setNewBarangay('');
        setNewAddress('');
        setNewMembershipStatus('Active');
        setNewPrivacyConsent(true);
        setShowAddModal(true);
    };

    const handleOpenEdit = (p: Parishioner) => {
        setEditingMember(p);
        setEditName(p.name);
        setEditZone(p.zone);
        setEditGkk(p.gkk || PARISH_ZONES_AND_GKKS[p.zone]?.[0] || '');
        setEditMinistry(p.ministry || 'None');
        setEditEmail(p.email || '');
        setEditPhone(p.phone || '');
        setEditPin(p.pin || '');
        setEditDob(p.dateOfBirth || '');
        setEditGender(p.gender || '');
        setEditCivilStatus(p.civilStatus || '');
        setEditBarangay(p.barangay || '');
        setEditAddress(p.address || '');
        setEditMembershipStatus(p.membershipStatus || 'Active');
    };

    const handleSaveEdit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingMember) return;
        setEditFormError(null);

        const cleanName = editName.trim();
        const cleanPin = sanitizeDigits(editPin, 4);
        const cleanPhone = sanitizeDigits(editPhone, 11);
        const cleanEmail = editEmail.trim().toLowerCase();

        if (!isValidPersonName(cleanName)) {
            setEditFormError('Full name must contain letters and valid name punctuation only (no numbers or symbols).');
            return;
        }
        if (!isValidPin(cleanPin)) {
            setEditFormError('Kiosk PIN must be exactly 4 numeric digits.');
            return;
        }
        if (cleanPhone && !isValidPhPhone(cleanPhone)) {
            setEditFormError('Phone number must be 11 digits starting with 09.');
            return;
        }
        if (cleanEmail && !isValidGmail(cleanEmail)) {
            setEditFormError('Email must be a valid @gmail.com address.');
            return;
        }
        if (editDob && !isValidDob(editDob)) {
            setEditFormError('Date of birth cannot be in the future.');
            return;
        }

        const emailChanged = cleanEmail !== (editingMember.email || '').toLowerCase();
        const updated: Parishioner = {
            ...editingMember,
            name: cleanName,
            zone: editZone,
            gkk: editGkk,
            ministry: editMinistry || 'None',
            email: cleanEmail,
            phone: cleanPhone,
            pin: cleanPin,
            dateOfBirth: editDob || null,
            gender: editGender || undefined,
            civilStatus: editCivilStatus || undefined,
            barangay: editBarangay.trim() || undefined,
            address: editAddress.trim() || undefined,
            membershipStatus: editMembershipStatus || 'Active',
            ...(emailChanged
                ? {
                      emailVerificationStatus: 'pending',
                      emailVerificationSentAt: new Date().toISOString(),
                      emailDeliveryFailedAt: undefined,
                      emailDeliveryError: undefined,
                      emailVerifiedAt: undefined,
                      emailVerifiedAddress: undefined,
                  }
                : {}),
        };
        onUpdateParishioner(updated);
        setEditingMember(null);
        setEditFormError(null);
        if (emailChanged) {
            setBannerMessage({
                type: 'info',
                text: `Email updated to ${cleanEmail}. Verification reset to Pending.`,
            });
        }
    };

    const filtered = parishioners
        .filter((p) => (selectedZone === 'All' ? true : p.zone === selectedZone))
        .filter((p) => (selectedGkk === 'All' ? true : p.gkk === selectedGkk))
        .filter((p) => (selectedMinistry === 'All' ? true : (p.ministry || 'None') === selectedMinistry))
        .filter((p) => (barangayFilter === 'All' ? true : (p.barangay || '') === barangayFilter))
        .filter((p) => (genderFilter === 'All' ? true : (p.gender || '') === genderFilter))
        .filter((p) => (membershipStatusFilter === 'All' ? true : (p.membershipStatus || 'Active') === membershipStatusFilter))
        .filter((p) => matchesAgeGroup(p.dateOfBirth, ageGroupFilter))
        .filter((p) => {
            if (statusFilter === 'Active') return p.isActive !== false;
            if (statusFilter === 'Archived') return p.isActive === false;
            return true;
        })
        .filter((p) =>
            searchQuery
                ? p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  p.memberId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (p.gkk && p.gkk.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  (p.barangay && p.barangay.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  (p.householdName && p.householdName.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  p.phone.includes(searchQuery)
                : true
        );

    const handleCreateMember = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const trimmedName = newName.trim();
        const trimmedGkk = (newGkk || '').trim();
        const cleanPin = newPin.replace(/\D/g, '');
        const cleanPhone = newPhone.replace(/\D/g, '');
        const cleanEmail = newEmail.trim().toLowerCase();

        // 1. Valid person name & required fields check
        if (!trimmedName) {
            setFormError('Full Name is required.');
            return;
        }
        if (!isValidPersonName(trimmedName)) {
            setFormError('Full Name must contain letters and valid punctuation only (no numbers or symbols).');
            return;
        }
        if (newDob && !isValidDob(newDob)) {
            setFormError('Date of birth must be a valid past date (after 1900).');
            return;
        }
        if (!newZone) {
            setFormError('Pastoral Zone is required and cannot be blank.');
            return;
        }
        if (!trimmedGkk) {
            setFormError('GKK Chapel Community is required and cannot be blank.');
            return;
        }
        // Ministry is OPTIONAL — defaults to 'None' for general parishioners

        // 2. 4-digit PIN check (always required, strictly 4 digits)
        if (!cleanPin) {
            setFormError('4-Digit Kiosk PIN is required and cannot be left blank.');
            return;
        }
        if (cleanPin.length !== 4) {
            setFormError(`Kiosk PIN must be exactly 4 numeric digits (currently ${cleanPin.length} digits). Example: 1917.`);
            return;
        }

        // 3. 11-digit phone number check (always required, strictly 11 digits starting with 09)
        if (!cleanPhone) {
            setFormError('11-digit mobile phone number is required and cannot be left blank.');
            return;
        }
        if (cleanPhone.length !== 11) {
            setFormError(`Contact phone must be exactly 11 digits (currently ${cleanPhone.length} digits). Example: 09171234567.`);
            return;
        }
        if (!cleanPhone.startsWith('09')) {
            setFormError('Phone number must start with 09 (Philippine 11-digit mobile standard, e.g. 09171234567).');
            return;
        }

        // 4. Valid email address check
        if (!cleanEmail) {
            setFormError('Email address is required and cannot be left blank.');
            return;
        }
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i;
        if (!emailRegex.test(cleanEmail)) {
            setFormError('Please enter a valid, complete email address (e.g. maria.santos@gmail.com).');
            return;
        }

        const nextNum = parishioners.length + 1;
        const newMember: Parishioner = {
            id: `par-${Date.now()}`,
            memberId: `FAT-2026-${String(nextNum).padStart(3, '0')}`,
            name: trimmedName,
            pin: cleanPin,
            zone: newZone,
            gkk: trimmedGkk,
            ministry: newMinistry || 'None',
            email: cleanEmail,
            phone: cleanPhone,
            dateOfBirth: newDob || null,
            gender: newGender || undefined,
            civilStatus: newCivilStatus || undefined,
            barangay: newBarangay.trim() || undefined,
            address: newAddress.trim() || undefined,
            membershipStatus: newMembershipStatus || 'Active',
            privacyConsentAt: newPrivacyConsent ? new Date().toISOString() : null,
            isActive: true,
            joinDate: new Date().toISOString().split('T')[0],
            emailVerificationStatus: 'pending',
            emailVerificationSentAt: new Date().toISOString(),
        };

        setIsCreatingMember(true);
        try {
            const res = await onAddParishioner(newMember);
            setShowAddModal(false);
            setFormError(null);
            setNewName('');
            setNewPin('');
            setNewEmail('');
            setNewPhone('');
            setNewZone('Zone 1');
            setNewGkk(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
            setNewMinistry('None');
            setNewDob('');
            setNewGender('');
            setNewCivilStatus('');
            setNewBarangay('');
            setNewAddress('');
            setNewMembershipStatus('Active');
            // Clear active filters so the newly registered parishioner immediately displays at the top as Pending Verification
            setSelectedZone('All');
            setSelectedGkk('All');
            setSelectedMinistry('All');
            setBarangayFilter('All');
            setAgeGroupFilter('All');
            setGenderFilter('All');
            setMembershipStatusFilter('All');
            setStatusFilter('Active');
            setSearchQuery('');
            const isFailed = res && res.verification_status === 'delivery_failed';
            setBannerMessage({
                type: isFailed ? 'error' : 'success',
                text:
                    (res && res.verification_message) ||
                    `Registration saved for ${trimmedName}. Verification email dispatched to ${cleanEmail}. Status is Pending Verification until confirmed.`,
            });
        } catch (err: any) {
            setFormError(err?.message || 'Unable to register parishioner. Please check the entered details and try again.');
        } finally {
            setIsCreatingMember(false);
        }
    };

    const handlePrintId = () => {
        window.print();
    };

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedFiltered = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const activeMembersCount = parishioners.filter((p) => p.isActive !== false).length;
    const verifiedEmailsCount = parishioners.filter((p) => p.emailVerificationStatus === 'verified').length;
    const pendingEmailsCount = parishioners.filter((p) => p.emailVerificationStatus !== 'verified').length;
    const activeFilterCount = [
        statusFilter !== 'All',
        selectedZone !== 'All',
        selectedGkk !== 'All',
        selectedMinistry !== 'All',
        barangayFilter !== 'All',
        ageGroupFilter !== 'All',
        genderFilter !== 'All',
        membershipStatusFilter !== 'All',
    ].filter(Boolean).length;

    const handleResetFilters = () => {
        setSearchQuery('');
        setStatusFilter('All');
        setSelectedZone('All');
        setSelectedGkk('All');
        setSelectedMinistry('All');
        setBarangayFilter('All');
        setAgeGroupFilter('All');
        setGenderFilter('All');
        setMembershipStatusFilter('All');
        setCurrentPage(1);
    };

    return (
        <div className="space-y-6">
            {/* Header with Add, Import & Export Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                        Parishioners
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {parishioners.length} registered &bull; {activeMembersCount} active
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href="/api/parish/parishioners/export"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-all"
                    >
                        <Download className="size-3.5 text-emerald-600" />
                        <span>Export CSV</span>
                    </a>
                    {canRegister && (
                        <>
                            <button
                                type="button"
                                onClick={() => setShowImportModal(true)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer"
                            >
                                <Upload className="size-3.5 text-indigo-600" />
                                <span>Import CSV</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowOptionalProfile(false);
                                    handleOpenAddModal();
                                }}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all cursor-pointer"
                            >
                                <UserPlus className="size-4" />
                                <span>Register Parishioner</span>
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Modern KPI Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="parish-card p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-medium text-slate-500">Total Parishioners</div>
                        <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{parishioners.length}</div>
                    </div>
                    <div className="size-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <Users className="size-5" />
                    </div>
                </div>
                <div className="parish-card p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-medium text-slate-500">Active Members</div>
                        <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{activeMembersCount}</div>
                    </div>
                    <div className="size-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <UserCheck className="size-5" />
                    </div>
                </div>
                <div className="parish-card p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-medium text-slate-500">Verified Emails</div>
                        <div className="text-2xl font-bold text-sky-700 tabular-nums mt-1">{verifiedEmailsCount}</div>
                    </div>
                    <div className="size-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                        <MailCheck className="size-5" />
                    </div>
                </div>
                <div className="parish-card p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-medium text-slate-500">Pending Verification</div>
                        <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{pendingEmailsCount}</div>
                    </div>
                    <div className="size-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                        <Clock className="size-5" />
                    </div>
                </div>
            </div>

            {/* Notification Banner */}
            {bannerMessage && (
                <div
                    className={`rounded-2xl p-4 text-xs flex items-center justify-between gap-3 animate-in fade-in ${
                        bannerMessage.type === 'success'
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : bannerMessage.type === 'error'
                            ? 'bg-rose-50 border border-rose-200 text-rose-800'
                            : 'bg-indigo-50 border border-indigo-200 text-indigo-800'
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        {bannerMessage.type === 'success' && <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />}
                        {bannerMessage.type === 'error' && <AlertCircle className="size-4 text-rose-600 shrink-0" />}
                        {bannerMessage.type === 'info' && <Clock className="size-4 text-indigo-600 shrink-0" />}
                        <span className="font-medium">{bannerMessage.text}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setBannerMessage(null)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {/* Modern Search & Collapsible Filter Bar */}
            <div className="parish-card p-4 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            placeholder="Search by name, member ID, GKK, barangay, phone, or PIN..."
                            className="parish-input pl-10"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowFilters((v) => !v)}
                            className={`inline-flex items-center justify-center gap-2 h-10 rounded-xl border px-3.5 text-xs font-semibold transition-all cursor-pointer ${
                                showFilters || activeFilterCount > 0
                                    ? 'border-[#15284b] bg-[#15284b]/5 text-[#15284b]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <SlidersHorizontal className="size-3.5" />
                            <span>Filters</span>
                            {activeFilterCount > 0 && (
                                <span className="rounded-full bg-[#15284b] text-white px-1.5 py-0.2 text-[10px] font-bold">
                                    {activeFilterCount}
                                </span>
                            )}
                            <ChevronDown className={`size-3.5 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
                        </button>
                        {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="inline-flex items-center justify-center h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                {showFilters && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                            <label className="parish-label">Account Status</label>
                            <select
                                value={statusFilter}
                                onChange={(e) => {
                                    setStatusFilter(e.target.value as 'All' | 'Active' | 'Archived');
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Members</option>
                                <option value="Active">Active Only</option>
                                <option value="Archived">Archived Only</option>
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">Pastoral Zone</label>
                            <select
                                value={selectedZone}
                                onChange={(e) => {
                                    setSelectedZone(e.target.value);
                                    setSelectedGkk('All');
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Zones (1-5)</option>
                                {zones.map((z) => (
                                    <option key={z} value={z}>{z}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">GKK Chapel</label>
                            <select
                                value={selectedGkk}
                                onChange={(e) => {
                                    setSelectedGkk(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All 24 GKKs</option>
                                {selectedZone !== 'All'
                                    ? (PARISH_ZONES_AND_GKKS[selectedZone as ZoneType] || []).map((g) => (
                                          <option key={g} value={g}>{g}</option>
                                      ))
                                    : Object.entries(PARISH_ZONES_AND_GKKS).flatMap(([z, list]) =>
                                          list.map((g) => (
                                              <option key={g} value={g}>{z}: {g}</option>
                                          ))
                                      )}
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">Ministry</label>
                            <select
                                value={selectedMinistry}
                                onChange={(e) => {
                                    setSelectedMinistry(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Ministries</option>
                                {ministries.map((m) => (
                                    <option key={m} value={m}>
                                        {m === 'None' ? 'General Parishioner (None)' : m}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">Barangay</label>
                            <select
                                value={barangayFilter}
                                onChange={(e) => {
                                    setBarangayFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Barangays</option>
                                {availableBarangays.map((b) => (
                                    <option key={b} value={b}>{b}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">Age Group</label>
                            <select
                                value={ageGroupFilter}
                                onChange={(e) => {
                                    setAgeGroupFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Ages</option>
                                <option value="Children (0-12)">Children (0-12)</option>
                                <option value="Youth (13-24)">Youth (13-24)</option>
                                <option value="Young Adults (25-39)">Young Adults (25-39)</option>
                                <option value="Adults (40-59)">Adults (40-59)</option>
                                <option value="Seniors (60+)">Seniors (60+)</option>
                                <option value="Unspecified">Unspecified</option>
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">Gender</label>
                            <select
                                value={genderFilter}
                                onChange={(e) => {
                                    setGenderFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Genders</option>
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Prefer not to say">Prefer not to say</option>
                            </select>
                        </div>

                        <div>
                            <label className="parish-label">Membership Status</label>
                            <select
                                value={membershipStatusFilter}
                                onChange={(e) => {
                                    setMembershipStatusFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="parish-select"
                            >
                                <option value="All">All Statuses</option>
                                <option value="Active">Active</option>
                                <option value="Inactive">Inactive</option>
                                <option value="Transferred">Transferred</option>
                                <option value="Deceased">Deceased</option>
                            </select>
                        </div>
                    </div>
                )}
            </div>

            {/* Parishioners Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto w-full">
                    <table className="w-full text-left text-xs min-w-[720px]">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                <th className="py-3 px-4">Member Name</th>
                                <th className="py-3 px-4">Member ID &amp; PIN</th>
                                <th className="py-3 px-4">Zone</th>
                                <th className="py-3 px-4">GKK Community</th>
                                <th className="py-3 px-4">Primary Ministry</th>
                                <th className="py-3 px-4">Contact Info</th>
                                <th className="py-3 px-4">Email Verification</th>
                                <th className="py-3 px-4">Status</th>
                                <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="py-12 text-center text-slate-400">
                                        <Users className="size-8 mx-auto text-slate-300 mb-2" />
                                        <p className="font-semibold text-slate-600">No parishioners found in the database.</p>
                                        <p className="text-[11px] text-slate-400 mt-1">
                                            Click &quot;Register New Parishioner&quot; above to add members with their respective Zone and GKK community!
                                        </p>
                                        {canRegister && (
                                            <button
                                                type="button"
                                                onClick={handleOpenAddModal}
                                                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-all cursor-pointer"
                                            >
                                                <UserPlus className="size-3.5" />
                                                <span>Register New Parishioner</span>
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                paginatedFiltered.map((p) => {
                                    const isActive = p.isActive !== false;

                                    return (
                                        <tr key={p.id} className={`hover:bg-slate-50/80 transition-colors ${!isActive ? 'opacity-60 bg-slate-50/40' : ''}`}>
                                            <td className="py-3.5 px-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-8 rounded-full bg-[#15284b] text-white flex items-center justify-center font-bold text-xs shrink-0">
                                                        {p.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-slate-900">{p.name}</div>
                                                        <div className="text-[10px] text-slate-400">Registered {p.joinDate}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="font-mono font-bold text-slate-800">{p.memberId}</div>
                                                <div className="text-[10px] font-mono text-slate-400">PIN: {p.pin}</div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <span className="font-semibold text-slate-800">{p.zone}</span>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="flex items-center gap-1.5 font-medium text-slate-700">
                                                    <MapPin className="size-3 text-amber-600 shrink-0" />
                                                    <span>{p.gkk || 'GKK Unassigned'}</span>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="flex flex-col gap-1 items-start">
                                                    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                                        !p.ministry || p.ministry === 'None'
                                                            ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                                            : 'bg-slate-100 text-slate-800'
                                                    }`}>
                                                        {!p.ministry || p.ministry === 'None' ? 'General Parishioner' : p.ministry}
                                                    </span>
                                                    {p.householdName && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                                            <Home className="size-2.5 text-amber-600" />
                                                            {p.householdName}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4 text-slate-600">
                                                <div>{p.phone}</div>
                                                <div className="text-[10px] text-slate-400">{p.email}</div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="flex flex-col gap-1 items-start">
                                                    {renderVerificationBadge(p)}
                                                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px]">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenStatusModal(p)}
                                                            className="text-indigo-600 hover:text-indigo-800 font-semibold underline cursor-pointer"
                                                        >
                                                            View
                                                        </button>
                                                        {p.emailVerificationStatus !== 'verified' && (
                                                            <>
                                                                <span className="text-slate-300">&bull;</span>
                                                                <button
                                                                    type="button"
                                                                    disabled={actionLoadingId === p.id}
                                                                    onClick={() => handleResendVerification(p)}
                                                                    className="text-amber-700 hover:text-amber-900 font-semibold underline cursor-pointer disabled:opacity-50"
                                                                >
                                                                    {actionLoadingId === p.id ? 'Sending...' : 'Resend'}
                                                                </button>
                                                            </>
                                                        )}
                                                        <span className="text-slate-300">&bull;</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenCorrectModal(p)}
                                                            className="text-slate-500 hover:text-slate-800 font-semibold underline cursor-pointer"
                                                        >
                                                            Correct
                                                        </button>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {isActive ? (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                                        <span className="size-1.5 rounded-full bg-emerald-500" />
                                                        Active
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-300">
                                                        <span className="size-1.5 rounded-full bg-slate-400" />
                                                        Archived
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {/* View Full Profile */}
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingProfile(p)}
                                                        className="p-1 rounded-lg border border-sky-200 text-sky-700 hover:bg-sky-50 transition-colors cursor-pointer"
                                                        title="View Full Parishioner Profile"
                                                    >
                                                        <Eye className="size-3.5" />
                                                    </button>

                                                    {/* View Pass */}
                                                    {canPrintPass && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setViewingIdCard(p)}
                                                            className="inline-flex items-center gap-1 rounded-lg bg-[#15284b] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1d396a] transition-colors cursor-pointer shadow-2xs"
                                                            title="View Sanctuary Pass"
                                                        >
                                                            <IdCard className="size-3" />
                                                            <span>Pass</span>
                                                        </button>
                                                    )}

                                                    {/* Email Verification Details */}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenStatusModal(p)}
                                                        className="p-1 rounded-lg border border-indigo-200 text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                                                        title="Email Verification & Deliverability Status"
                                                    >
                                                        <MailCheck className="size-3.5" />
                                                    </button>

                                                    {/* Edit Member */}
                                                    {canEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenEdit(p)}
                                                            className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                                                            title="Edit Member"
                                                        >
                                                            <Edit2 className="size-3.5" />
                                                        </button>
                                                    )}

                                                    {/* Archive / Restore Member */}
                                                    {isActive && canArchive && onArchiveParishioner && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onArchiveParishioner(p.id)}
                                                            className="p-1 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                                                            title="Archive Member"
                                                        >
                                                            <Archive className="size-3.5" />
                                                        </button>
                                                    )}
                                                    {!isActive && canRestore && onRestoreParishioner && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onRestoreParishioner(p.id)}
                                                            className="p-1 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                                                            title="Restore Member"
                                                        >
                                                            <RotateCcw className="size-3.5" />
                                                        </button>
                                                    )}

                                                    {/* Delete Member */}
                                                    {canDelete && onDeleteParishioner && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeletingMember(p)}
                                                            className="p-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                                            title="Delete Member"
                                                        >
                                                            <Trash2 className="size-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <PaginationBar
                    currentPage={safePage}
                    totalItems={filtered.length}
                    pageSize={pageSize}
                    onPageChange={setCurrentPage}
                    itemLabel="parishioners"
                />
            </div>

            {/* Official ID Pass Modal */}
            {viewingIdCard && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-4 sm:p-6 shadow-2xl space-y-4 max-h-[95vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <h3 className="font-bold text-slate-900 text-sm">Official Parish Identification Pass</h3>
                            <button
                                type="button"
                                onClick={() => setViewingIdCard(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        {/* ID CARD PREVIEW (Printable) */}
                        <div
                            id="parish-id-card"
                            className="relative overflow-hidden rounded-2xl bg-[#162c4e] text-white p-6 shadow-xl border-2 border-amber-400/70"
                        >
                            <div className="pointer-events-none absolute -bottom-10 -right-10 opacity-15 select-none">
                                <ParishCrest size={220} />
                            </div>

                            <div className="flex items-center justify-between gap-3 border-b border-amber-400/30 pb-3">
                                <div className="flex items-center gap-2.5">
                                    <ParishCrest size={40} />
                                    <div>
                                        <span className="block text-[9px] uppercase tracking-widest text-slate-300 font-semibold">
                                            Diocese of Digos
                                        </span>
                                        <h4 className="text-xs font-bold text-white font-serif">
                                            OUR LADY OF FATIMA PARISH
                                        </h4>
                                        <span className="text-[9px] italic text-amber-300 font-serif">
                                            &ldquo;Cura Dei Genetrix&rdquo;
                                        </span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="inline-block rounded-sm bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[8px] font-black uppercase">
                                        OFFICIAL PASS
                                    </span>
                                </div>
                            </div>

                            <div className="my-4 grid grid-cols-12 gap-3 items-center">
                                <div className="col-span-4 flex flex-col items-center">
                                    <div className="size-20 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 p-0.5 shadow-md">
                                        <div className="size-full rounded-[10px] bg-[#162c4e] flex items-center justify-center text-amber-300 font-bold text-2xl font-serif">
                                            {viewingIdCard.name
                                                .split(' ')
                                                .map((n) => n[0])
                                                .join('')
                                                .slice(0, 2)}
                                        </div>
                                    </div>
                                    <span className="mt-1.5 font-mono text-[9px] text-amber-300 font-bold">
                                        PIN: {viewingIdCard.pin}
                                    </span>
                                </div>

                                <div className="col-span-8 space-y-1">
                                    <h5 className="font-bold text-white text-sm font-serif leading-tight">
                                        {viewingIdCard.name}
                                    </h5>
                                    <div className="inline-block rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-400/40">
                                        {viewingIdCard.ministry}
                                    </div>
                                    <p className="text-[10px] text-slate-300 pt-0.5">
                                        {viewingIdCard.zone} &bull; <strong className="text-white">{viewingIdCard.gkk || 'GKK Unassigned'}</strong>
                                    </p>
                                    <p className="text-[9px] font-mono text-slate-400">
                                        Member ID: <strong className="text-white">{viewingIdCard.memberId}</strong>
                                    </p>
                                </div>
                            </div>

                            <div className="border-t border-amber-400/20 pt-2 flex items-center justify-between text-[8px] text-slate-300">
                                <span>Sanctuary Presence Verified</span>
                                <span>Digos City, Davao del Sur</span>
                            </div>
                        </div>

                        <div className="flex items-center justify-between pt-2">
                            <button
                                type="button"
                                onClick={() => setViewingIdCard(null)}
                                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={handlePrintId}
                                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                                <Printer className="size-3.5" />
                                <span>Print Pass</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Member Modal */}
            {editingMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh] overflow-hidden">
                        {/* Sticky Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-[#15284b]/10 text-[#15284b] flex items-center justify-center">
                                    <Edit2 className="size-4" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 tracking-tight">Edit Parishioner</h3>
                                    <p className="text-xs text-slate-500">{editingMember.memberId}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingMember(null)}
                                className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                                {editFormError && (
                                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-center gap-2.5">
                                        <AlertCircle className="size-4 shrink-0 text-rose-600" />
                                        <span className="font-medium">{editFormError}</span>
                                    </div>
                                )}

                                {/* Section 1: Identity & Contact */}
                                <div className="space-y-3.5">
                                    <div className="parish-section-title">Account &amp; Contact</div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="sm:col-span-2">
                                            <label className="parish-label">Full Name *</label>
                                            <input
                                                type="text"
                                                required
                                                value={editName}
                                                onChange={(e) => setEditName(sanitizePersonName(e.target.value))}
                                                className="parish-input"
                                            />
                                        </div>
                                        <div>
                                            <label className="parish-label">Email Address</label>
                                            <input
                                                type="email"
                                                value={editEmail}
                                                onChange={(e) => setEditEmail(e.target.value)}
                                                className="parish-input"
                                            />
                                        </div>
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                                                <span className={`text-[10px] font-mono font-semibold ${editPhone.length === 11 && editPhone.startsWith('09') ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                    {editPhone.length}/11
                                                </span>
                                            </div>
                                            <input
                                                type="tel"
                                                inputMode="numeric"
                                                maxLength={11}
                                                placeholder="09171234567"
                                                value={editPhone}
                                                onChange={(e) => setEditPhone(sanitizeDigits(e.target.value, 11))}
                                                className="parish-input font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Section 2: Parish Assignment */}
                                <div className="space-y-3.5 pt-4 border-t border-slate-100">
                                    <div className="parish-section-title">Parish Assignment</div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="parish-label">Pastoral Zone</label>
                                            <select
                                                value={editZone}
                                                onChange={(e) => {
                                                    const newZ = e.target.value as ZoneType;
                                                    setEditZone(newZ);
                                                    setEditGkk(PARISH_ZONES_AND_GKKS[newZ]?.[0] || '');
                                                }}
                                                className="parish-select"
                                            >
                                                {zones.map((z) => (
                                                    <option key={z} value={z}>{z}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="parish-label">GKK Chapel</label>
                                            <select
                                                value={editGkk}
                                                onChange={(e) => setEditGkk(e.target.value)}
                                                className="parish-select"
                                            >
                                                {(PARISH_ZONES_AND_GKKS[editZone] || []).map((g) => (
                                                    <option key={g} value={g}>{g}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="parish-label">Ministry (Optional)</label>
                                            <select
                                                value={editMinistry}
                                                onChange={(e) => setEditMinistry(e.target.value as MinistryType)}
                                                className="parish-select"
                                            >
                                                {ministries.map((m) => (
                                                    <option key={m} value={m}>
                                                        {m === 'None' ? 'None (General Parishioner)' : m}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="text-xs font-semibold text-slate-700">4-Digit Kiosk PIN</label>
                                                <span className={`text-[10px] font-mono font-semibold ${editPin.length === 4 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                    {editPin.length}/4
                                                </span>
                                            </div>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={4}
                                                value={editPin}
                                                onChange={(e) => setEditPin(sanitizeDigits(e.target.value, 4))}
                                                className="parish-input font-mono tracking-widest"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Section 3: Personal & Residential */}
                                <div className="space-y-3.5 pt-4 border-t border-slate-100">
                                    <div className="parish-section-title">Personal &amp; Residential</div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="parish-label">Date of Birth</label>
                                            <input
                                                type="date"
                                                min="1900-01-01"
                                                max={todayIsoDate()}
                                                value={editDob}
                                                onChange={(e) => setEditDob(e.target.value)}
                                                className="parish-input"
                                            />
                                        </div>
                                        <div>
                                            <label className="parish-label">Gender</label>
                                            <select value={editGender} onChange={(e) => setEditGender(e.target.value)} className="parish-select">
                                                <option value="">Unspecified</option>
                                                <option value="Male">Male</option>
                                                <option value="Female">Female</option>
                                                <option value="Prefer not to say">Prefer not to say</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="parish-label">Civil Status</label>
                                            <select value={editCivilStatus} onChange={(e) => setEditCivilStatus(e.target.value)} className="parish-select">
                                                <option value="">Unspecified</option>
                                                <option value="Single">Single</option>
                                                <option value="Married">Married</option>
                                                <option value="Widowed">Widowed</option>
                                                <option value="Separated">Separated</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="parish-label">Membership Status</label>
                                            <select value={editMembershipStatus} onChange={(e) => setEditMembershipStatus(e.target.value)} className="parish-select">
                                                <option value="Active">Active</option>
                                                <option value="Inactive">Inactive</option>
                                                <option value="Transferred">Transferred</option>
                                                <option value="Deceased">Deceased</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="parish-label">Barangay</label>
                                            <input
                                                type="text"
                                                placeholder="e.g. Brgy. Tres de Mayo"
                                                value={editBarangay}
                                                onChange={(e) => setEditBarangay(e.target.value)}
                                                className="parish-input"
                                            />
                                        </div>
                                        <div>
                                            <label className="parish-label">Complete Address</label>
                                            <input
                                                type="text"
                                                placeholder="House No., Street, Purok"
                                                value={editAddress}
                                                onChange={(e) => setEditAddress(e.target.value)}
                                                className="parish-input"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Sticky Footer */}
                            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setEditingMember(null)}
                                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2.5 rounded-xl bg-[#15284b] text-xs font-semibold text-white hover:bg-[#1d396a] shadow-xs cursor-pointer transition-colors"
                                >
                                    Save Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {deletingMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 text-rose-600">
                            <div className="size-10 rounded-full bg-rose-50 flex items-center justify-center">
                                <Trash2 className="size-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-900 text-base">Delete Parishioner</h3>
                                <p className="text-xs text-slate-500">This action will remove member and login record</p>
                            </div>
                        </div>

                        <p className="text-xs text-slate-600">
                            Are you sure you want to permanently delete <strong className="text-slate-900">{deletingMember.name}</strong> ({deletingMember.memberId})?
                        </p>

                        <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setDeletingMember(null)}
                                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer font-bold text-xs"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (onDeleteParishioner) onDeleteParishioner(deletingMember.id);
                                    setDeletingMember(null);
                                }}
                                className="px-5 py-2 rounded-xl bg-rose-600 text-white hover:bg-rose-700 cursor-pointer font-bold text-xs"
                            >
                                Yes, Delete Member
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Register Member Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh] overflow-hidden">
                        {/* Sticky Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-[#15284b] text-amber-300 flex items-center justify-center shadow-xs">
                                    <UserPlus className="size-4.5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 tracking-tight">Register Parishioner</h3>
                                    <p className="text-xs text-slate-500">Verification email is sent automatically on save</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAddModal(false);
                                    setFormError(null);
                                }}
                                className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateMember} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                                {/* Validation Error Alert Banner */}
                                {formError && (
                                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in">
                                        <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                                        <span className="font-medium">{formError}</span>
                                    </div>
                                )}

                                {/* Section 1: Account & Contact */}
                                <div className="space-y-3.5">
                                    <div className="parish-section-title">Account &amp; Contact</div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="sm:col-span-2">
                                            <label className="parish-label">
                                                Full Name <span className="text-rose-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="Maria Teresa Santos"
                                                value={newName}
                                                onChange={(e) => {
                                                    setNewName(sanitizePersonName(e.target.value));
                                                    if (formError) setFormError(null);
                                                }}
                                                className="parish-input"
                                            />
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="text-xs font-semibold text-slate-700">
                                                    Email Address <span className="text-rose-500">*</span>
                                                </label>
                                                {newEmail.length > 0 && (
                                                    <span className={`text-[10px] font-semibold ${
                                                        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(newEmail)
                                                            ? 'text-emerald-600'
                                                            : 'text-amber-600'
                                                    }`}>
                                                        {/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(newEmail) ? 'Valid' : 'Incomplete'}
                                                    </span>
                                                )}
                                            </div>
                                            <input
                                                type="email"
                                                required
                                                placeholder="name@gmail.com"
                                                value={newEmail}
                                                onChange={(e) => {
                                                    setNewEmail(e.target.value.trim());
                                                    if (formError) setFormError(null);
                                                }}
                                                className={`parish-input ${
                                                    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(newEmail)
                                                        ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/15'
                                                        : ''
                                                }`}
                                            />
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="text-xs font-semibold text-slate-700">
                                                    Mobile Number <span className="text-rose-500">*</span>
                                                </label>
                                                <span className={`text-[10px] font-mono font-semibold ${
                                                    newPhone.length === 11 && newPhone.startsWith('09')
                                                        ? 'text-emerald-600'
                                                        : newPhone.length > 0
                                                        ? 'text-amber-600'
                                                        : 'text-slate-400'
                                                }`}>
                                                    {newPhone.length}/11
                                                </span>
                                            </div>
                                            <input
                                                type="tel"
                                                inputMode="numeric"
                                                maxLength={11}
                                                required
                                                placeholder="09171234567"
                                                value={newPhone}
                                                onChange={(e) => {
                                                    setNewPhone(sanitizeDigits(e.target.value, 11));
                                                    if (formError) setFormError(null);
                                                }}
                                                className={`parish-input font-mono ${
                                                    newPhone.length === 11 && newPhone.startsWith('09')
                                                        ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/15'
                                                        : ''
                                                }`}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Section 2: Parish Assignment & Kiosk PIN */}
                                <div className="space-y-3.5 pt-4 border-t border-slate-100">
                                    <div className="parish-section-title">Parish Assignment</div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="parish-label">
                                                Pastoral Zone <span className="text-rose-500">*</span>
                                            </label>
                                            <select
                                                value={newZone}
                                                required
                                                onChange={(e) => handleZoneChange(e.target.value as ZoneType)}
                                                className="parish-select"
                                            >
                                                {zones.map((z) => (
                                                    <option key={z} value={z}>{z}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="parish-label">
                                                GKK Chapel <span className="text-rose-500">*</span>
                                            </label>
                                            <select
                                                value={newGkk}
                                                required
                                                onChange={(e) => {
                                                    setNewGkk(e.target.value);
                                                    if (formError) setFormError(null);
                                                }}
                                                className="parish-select"
                                            >
                                                {(PARISH_ZONES_AND_GKKS[newZone] || []).map((g) => (
                                                    <option key={g} value={g}>{g}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="parish-label">Ministry (Optional)</label>
                                            <select
                                                value={newMinistry}
                                                onChange={(e) => {
                                                    setNewMinistry(e.target.value as MinistryType);
                                                    if (formError) setFormError(null);
                                                }}
                                                className="parish-select"
                                            >
                                                {ministries.map((m) => (
                                                    <option key={m} value={m}>
                                                        {m === 'None' ? 'None (General Parishioner)' : m}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="text-xs font-semibold text-slate-700">
                                                    4-Digit Kiosk PIN <span className="text-rose-500">*</span>
                                                </label>
                                                <span className={`text-[10px] font-mono font-semibold ${
                                                    newPin.length === 4
                                                        ? 'text-emerald-600'
                                                        : newPin.length > 0
                                                        ? 'text-amber-600'
                                                        : 'text-slate-400'
                                                }`}>
                                                    {newPin.length}/4
                                                </span>
                                            </div>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={4}
                                                required
                                                placeholder="1917"
                                                value={newPin}
                                                onChange={(e) => {
                                                    setNewPin(sanitizeDigits(e.target.value, 4));
                                                    if (formError) setFormError(null);
                                                }}
                                                className={`parish-input font-mono tracking-widest ${
                                                    newPin.length === 4
                                                        ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/15'
                                                        : ''
                                                }`}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Section 3: Collapsible Optional Personal & Residential Profile */}
                                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setShowOptionalProfile((v) => !v)}
                                        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-100/60 transition-colors cursor-pointer"
                                    >
                                        <div>
                                            <div className="text-xs font-semibold text-slate-800">
                                                Personal &amp; Residential Details
                                            </div>
                                            <div className="text-[11px] text-slate-500">
                                                Optional &bull; Date of birth, gender, civil status, barangay &amp; address
                                            </div>
                                        </div>
                                        <ChevronDown className={`size-4 text-slate-500 transition-transform ${showOptionalProfile ? 'rotate-180' : ''}`} />
                                    </button>

                                    {showOptionalProfile && (
                                        <div className="px-4 pb-4 pt-3 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white">
                                            <div>
                                                <label className="parish-label">Date of Birth</label>
                                                <input
                                                    type="date"
                                                    min="1900-01-01"
                                                    max={todayIsoDate()}
                                                    value={newDob}
                                                    onChange={(e) => setNewDob(e.target.value)}
                                                    className="parish-input"
                                                />
                                            </div>
                                            <div>
                                                <label className="parish-label">Gender</label>
                                                <select value={newGender} onChange={(e) => setNewGender(e.target.value)} className="parish-select">
                                                    <option value="">Select gender</option>
                                                    <option value="Male">Male</option>
                                                    <option value="Female">Female</option>
                                                    <option value="Prefer not to say">Prefer not to say</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="parish-label">Civil Status</label>
                                                <select value={newCivilStatus} onChange={(e) => setNewCivilStatus(e.target.value)} className="parish-select">
                                                    <option value="">Select civil status</option>
                                                    <option value="Single">Single</option>
                                                    <option value="Married">Married</option>
                                                    <option value="Widowed">Widowed</option>
                                                    <option value="Separated">Separated</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="parish-label">Membership Status</label>
                                                <select value={newMembershipStatus} onChange={(e) => setNewMembershipStatus(e.target.value)} className="parish-select">
                                                    <option value="Active">Active</option>
                                                    <option value="Inactive">Inactive</option>
                                                    <option value="Transferred">Transferred</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="parish-label">Barangay</label>
                                                <input
                                                    type="text"
                                                    placeholder="Brgy. Tres de Mayo"
                                                    value={newBarangay}
                                                    onChange={(e) => setNewBarangay(e.target.value)}
                                                    className="parish-input"
                                                />
                                            </div>
                                            <div>
                                                <label className="parish-label">Residential Address</label>
                                                <input
                                                    type="text"
                                                    placeholder="House No., Street, Purok"
                                                    value={newAddress}
                                                    onChange={(e) => setNewAddress(e.target.value)}
                                                    className="parish-input"
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Compact Data Privacy Consent */}
                                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 cursor-pointer text-[11px] text-slate-600">
                                    <input
                                        type="checkbox"
                                        checked={newPrivacyConsent}
                                        onChange={(e) => setNewPrivacyConsent(e.target.checked)}
                                        className="mt-0.5 size-4 rounded border-slate-300"
                                    />
                                    <span className="leading-relaxed">
                                        <strong className="text-slate-800">RA 10173 Data Privacy Consent:</strong> Record will be processed solely for parish administration, sacraments, and official communication.
                                    </span>
                                </label>
                            </div>

                            {/* Sticky Footer */}
                            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
                                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500">
                                    <ShieldCheck className="size-3.5 text-indigo-600" />
                                    <span>48-hour verification link sent via email</span>
                                </div>
                                <div className="flex items-center gap-2.5 ml-auto">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowAddModal(false);
                                            setFormError(null);
                                        }}
                                        className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isCreatingMember}
                                        className="px-5 py-2.5 rounded-xl bg-[#15284b] text-xs font-semibold text-white hover:bg-[#1d396a] disabled:opacity-60 cursor-pointer shadow-xs transition-all"
                                    >
                                        {isCreatingMember ? 'Registering...' : 'Register Parishioner'}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Email Verification Status & Deliverability Modal */}
            {statusMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2.5">
                                <div className="size-9 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-700">
                                    <MailCheck className="size-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base font-serif">Email Verification Status</h3>
                                    <p className="text-[11px] text-slate-500">Mailbox ownership &amp; SMTP deliverability verification</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setStatusMember(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        {/* Member Summary Header */}
                        <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200 space-y-1">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-900 text-sm">{statusMember.name}</span>
                                <span className="font-mono text-[11px] text-slate-500 font-semibold">{statusMember.memberId}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 flex items-center gap-2">
                                <span>{statusMember.ministry}</span>
                                <span>&bull;</span>
                                <span>{statusMember.zone} ({statusMember.gkk || 'GKK Unassigned'})</span>
                            </div>
                        </div>

                        {/* Status Card */}
                        <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-700">Current Verification Status:</span>
                                {renderVerificationBadge(statusMember)}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                                <div>
                                    <span className="block text-[10px] uppercase font-bold text-slate-400">Target Email</span>
                                    <span className="font-semibold text-slate-900 break-all">{statusMember.email || 'None'}</span>
                                </div>
                                <div>
                                    <span className="block text-[10px] uppercase font-bold text-slate-400">Last Dispatched</span>
                                    <span className="font-medium text-slate-700">
                                        {statusMember.emailVerificationSentAt
                                            ? new Date(statusMember.emailVerificationSentAt).toLocaleString()
                                            : 'Not dispatched yet'}
                                    </span>
                                </div>
                            </div>

                            {/* Verified details */}
                            {statusMember.emailVerificationStatus === 'verified' && (
                                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                                    <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                                        <CheckCircle2 className="size-4 text-emerald-600" />
                                        <span>Mailbox Ownership Confirmed</span>
                                    </div>
                                    <p className="text-[11px] text-emerald-700">
                                        Verified on {statusMember.emailVerifiedAt ? new Date(statusMember.emailVerifiedAt).toLocaleString() : 'Confirmed'}.
                                        {statusMember.emailVerifiedAddress && (
                                            <> Address verified: <strong>{statusMember.emailVerifiedAddress}</strong>.</>
                                        )}
                                    </p>
                                </div>
                            )}

                            {/* Delivery Failed Details */}
                            {statusMember.emailVerificationStatus === 'delivery_failed' && (
                                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900 space-y-1">
                                    <div className="flex items-center gap-1.5 font-bold text-rose-800">
                                        <AlertTriangle className="size-4 text-rose-600" />
                                        <span>SMTP Delivery Failed</span>
                                    </div>
                                    <p className="text-[11px] text-rose-700 font-mono break-all">
                                        {statusMember.emailDeliveryError || 'Mail transport was unable to deliver message to destination.'}
                                    </p>
                                    <p className="text-[10px] text-rose-600 mt-1">
                                        Please correct the recipient address below or check SMTP mail server credentials.
                                    </p>
                                </div>
                            )}

                            {/* Expired Details */}
                            {isVerificationExpired(statusMember) && (
                                <div className="rounded-xl bg-slate-100 border border-slate-300 p-3 text-xs text-slate-800 space-y-1">
                                    <div className="flex items-center gap-1.5 font-bold text-slate-700">
                                        <Clock className="size-4 text-slate-500" />
                                        <span>Verification Link Expired</span>
                                    </div>
                                    <p className="text-[11px] text-slate-600">
                                        The 48-hour secure verification window has lapsed without confirmation. Click &quot;Resend Verification Email&quot; to issue a fresh link.
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* 6-Digit Verification Code & Instant Admin Verification */}
                        {statusMember.emailVerificationStatus !== 'verified' && (
                            <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/60 border border-amber-200/80 p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] uppercase font-bold text-amber-900 tracking-wider flex items-center gap-1.5">
                                        <Mail className="size-3.5 text-amber-700" />
                                        6-Digit Verification Code
                                    </span>
                                    <span className="text-[10px] bg-amber-200/80 text-amber-900 px-2.5 py-0.5 rounded-full font-bold">
                                        Expires in 48h
                                    </span>
                                </div>

                                <div className="flex items-center justify-between bg-white rounded-xl border border-amber-300/80 p-3 shadow-xs">
                                    <div>
                                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Passcode</div>
                                        <div className="font-mono text-2xl font-black text-slate-900 tracking-widest">
                                            {statusMember.emailVerificationToken || '------'}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {statusMember.emailVerificationToken && (
                                            <button
                                                type="button"
                                                onClick={() => handleCopyCode(statusMember.emailVerificationToken!)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                                                title="Copy Code"
                                            >
                                                {copiedCode ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5 text-slate-500" />}
                                                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleDirectVerify(statusMember)}
                                            disabled={isDirectVerifying}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                            <CheckCircle2 className="size-3.5" />
                                            <span>{isDirectVerifying ? 'Verifying...' : 'Verify Now'}</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="text-[11px] text-amber-900/85 leading-relaxed">
                                    The parishioner can verify by entering this code at{' '}
                                    <a
                                        href="/parish/verify-code"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline font-bold text-amber-950 inline-flex items-center gap-0.5"
                                    >
                                        /parish/verify-code <ExternalLink className="size-3" />
                                    </a>{' '}
                                    or clicking their email link. As Super Admin, you can also click <strong>Verify Now</strong> to verify directly.
                                </div>
                            </div>
                        )}

                        {/* Local Dev & Real Inbox Delivery Helper Notice */}
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex items-start gap-2.5">
                            <AlertCircle className="size-4 text-slate-500 shrink-0 mt-0.5" />
                            <div>
                                <span className="font-bold text-slate-800">Email Delivery Notice: </span>
                                If your system is currently using <code className="text-slate-900 font-mono text-[10px] bg-slate-200/70 px-1 py-0.5 rounded">MAIL_MAILER=log</code>, messages are recorded in <code className="text-slate-900 font-mono text-[10px] bg-slate-200/70 px-1 py-0.5 rounded">storage/logs/laravel.log</code> instead of external inboxes. To send directly to Gmail inboxes, configure your Google App Password in <code className="text-slate-900 font-mono text-[10px] bg-slate-200/70 px-1 py-0.5 rounded">.env</code>.
                            </div>
                        </div>

                        {/* Security & Deliverability Shield Checklist */}
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                            <span className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                                System Deliverability &amp; Anti-Fraud Controls
                            </span>
                            <div className="grid grid-cols-2 gap-2 text-[11px]">
                                <div className="flex items-center gap-1.5 text-slate-700">
                                    <Check className="size-3.5 text-emerald-600 shrink-0" />
                                    <span>RFC Format Verified</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-slate-700">
                                    <Check className="size-3.5 text-emerald-600 shrink-0" />
                                    <span>DNS / MX Records Checked</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-slate-700">
                                    <Check className="size-3.5 text-emerald-600 shrink-0" />
                                    <span>Disposable Mail Blocked</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-slate-700">
                                    <Check className="size-3.5 text-emerald-600 shrink-0" />
                                    <span>HMAC-Signed 48h URL</span>
                                </div>
                            </div>
                        </div>

                        {/* Modal Action Buttons */}
                        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => handleOpenCorrectModal(statusMember)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
                            >
                                <Edit2 className="size-3.5" />
                                <span>Correct Email Address</span>
                            </button>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setStatusMember(null)}
                                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                    Close
                                </button>
                                {statusMember.emailVerificationStatus !== 'verified' && (
                                    <button
                                        type="button"
                                        disabled={actionLoadingId === statusMember.id}
                                        onClick={() => handleResendVerification(statusMember)}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer disabled:opacity-50 transition-colors"
                                    >
                                        <Send className="size-3.5" />
                                        <span>{actionLoadingId === statusMember.id ? 'Sending Link...' : 'Resend Verification Email'}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Correct Parishioner Email Address Modal */}
            {correctingMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base font-serif">Correct Email Address</h3>
                                <p className="text-xs text-slate-500">Update mailbox address and re-dispatch verification</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCorrectingMember(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        {/* Notice Alert */}
                        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                            <AlertCircle className="size-4.5 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <div className="font-bold text-amber-900">Verification Reset Notice</div>
                                <div className="mt-0.5 text-[11px] text-amber-800 leading-relaxed">
                                    Updating the email address resets verification status to <strong>Pending Verification</strong>, runs DNS/MX existence checks on the new domain, and immediately delivers a fresh 48-hour verification link.
                                </div>
                            </div>
                        </div>

                        {correctEmailError && (
                            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start gap-2">
                                <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                    <div className="font-bold">Deliverability Error</div>
                                    <div className="text-[11px] mt-0.5">{correctEmailError}</div>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleSubmitCorrectEmail} className="space-y-4 text-xs">
                            <div className="space-y-1">
                                <label className="block font-bold text-slate-700">Parishioner</label>
                                <div className="rounded-xl bg-slate-50 p-2.5 font-medium text-slate-800 border border-slate-200">
                                    {correctingMember.name} <span className="font-mono text-slate-500">({correctingMember.memberId})</span>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="block font-bold text-slate-700">
                                    New / Corrected Email Address <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="email"
                                    required
                                    placeholder="correct.parishioner@example.com"
                                    value={correctedEmailInput}
                                    onChange={(e) => {
                                        setCorrectedEmailInput(e.target.value);
                                        if (correctEmailError) setCorrectEmailError(null);
                                    }}
                                    className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                />
                                <p className="text-[10px] text-slate-500 mt-1">
                                    Must be an active, deliverable mailbox. Disposable email providers will be rejected.
                                </p>
                            </div>

                            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setCorrectingMember(null)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer font-bold text-xs"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCorrecting}
                                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer shadow-xs disabled:opacity-50 transition-colors"
                                >
                                    <Send className="size-3.5" />
                                    <span>{isCorrecting ? 'Validating & Delivering...' : 'Update & Dispatch Link'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Full Parishioner Profile Modal (Module 1) */}
            {viewingProfile && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="size-11 rounded-2xl bg-[#15284b] text-amber-300 flex items-center justify-center font-black text-base font-serif">
                                    {viewingProfile.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base font-serif">{viewingProfile.name}</h3>
                                    <p className="text-xs text-slate-500 font-mono">
                                        {viewingProfile.memberId} &bull; {viewingProfile.membershipStatus || 'Active'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setViewingProfile(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Primary Ministry</div>
                                <div className="font-bold text-slate-900 mt-0.5">
                                    {!viewingProfile.ministry || viewingProfile.ministry === 'None' ? 'General Parishioner' : viewingProfile.ministry}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Zone &amp; GKK</div>
                                <div className="font-bold text-slate-900 mt-0.5">
                                    {viewingProfile.zone} &bull; {viewingProfile.gkk || 'Unassigned'}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Date of Birth / Age</div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                    {viewingProfile.dateOfBirth
                                        ? `${viewingProfile.dateOfBirth} (${computeAge(viewingProfile.dateOfBirth) ?? '?'} yrs)`
                                        : 'Not recorded'}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Gender &amp; Civil Status</div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                    {viewingProfile.gender || 'Unspecified'} &bull; {viewingProfile.civilStatus || 'Unspecified'}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80 col-span-2">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Barangay &amp; Address</div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                    {viewingProfile.barangay ? `Brgy. ${viewingProfile.barangay}` : 'Barangay not specified'}
                                    {viewingProfile.address ? ` — ${viewingProfile.address}` : ''}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Household / Family</div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                    {viewingProfile.householdName
                                        ? `${viewingProfile.householdName} (${viewingProfile.householdRole || 'Member'})`
                                        : 'Not linked to a household'}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Registration Date</div>
                                <div className="font-semibold text-slate-900 mt-0.5">{viewingProfile.joinDate}</div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80 col-span-2">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Contact &amp; Verification</div>
                                <div className="font-semibold text-slate-900 mt-0.5 flex flex-wrap items-center justify-between gap-2">
                                    <span>{viewingProfile.phone} &bull; {viewingProfile.email}</span>
                                    {renderVerificationBadge(viewingProfile)}
                                </div>
                            </div>
                        </div>

                        {viewingProfile.ministries && viewingProfile.ministries.length > 0 && (
                            <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-3 text-xs">
                                <div className="text-[10px] font-bold uppercase text-indigo-800 mb-1.5">Active Ministry Memberships</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {viewingProfile.ministries.map((m) => (
                                        <span key={m} className="rounded-full bg-white border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-900">
                                            {m}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                            <span>
                                RA 10173 Privacy Consent:{' '}
                                <strong className="text-slate-700">
                                    {viewingProfile.privacyConsentAt ? `Recorded (${new Date(viewingProfile.privacyConsentAt).toLocaleDateString()})` : 'Pending'}
                                </strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => setViewingProfile(null)}
                                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Import Parishioners CSV Modal */}
            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base font-serif">Import Parishioners (CSV)</h3>
                                <p className="text-xs text-slate-500">Bulk upload registered parish members without duplicates</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowImportModal(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>
                        <form onSubmit={handleImportCsv} className="space-y-4 text-xs">
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
                                <div className="font-bold text-slate-800">Expected CSV Columns:</div>
                                <code className="block font-mono text-[10px] text-indigo-700">
                                    name, email, phone, zone, gkk, ministry, date_of_birth, gender, civil_status, barangay, address
                                </code>
                                <p className="text-slate-500">Existing emails are automatically skipped to prevent duplicate records.</p>
                            </div>
                            <input
                                type="file"
                                accept=".csv,.txt"
                                required
                                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                                className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-800 bg-white"
                            />
                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowImportModal(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isImporting || !importFile}
                                    className="px-5 py-2 rounded-xl bg-[#15284b] text-white font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    {isImporting ? 'Importing...' : 'Upload & Import'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
