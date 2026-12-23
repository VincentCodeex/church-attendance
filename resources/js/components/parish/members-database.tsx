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
    QrCode,
    GitMerge,
} from 'lucide-react';
import { ParishCrest } from '@/components/parish/parish-crest';
import { SacramentalRecordsPanel } from '@/components/parish/sacramental-records-panel';
import { DuplicateParishionerMatch, MinistryType, PARISH_ZONES_AND_GKKS, Parishioner, ZoneType } from '@/types/parish';
import {
    apiResendVerification,
    apiCorrectEmail,
    apiGetVerificationStatus,
    apiVerifyCode,
    apiImportParishionersCsv,
    apiCheckDuplicates,
    apiMergeParishioners,
} from '@/lib/parish-api';
import {
    DIGOS_BARANGAYS,
    NAME_EXTENSION_OPTIONS,
    PHILIPPINE_REGIONS,
    calculateAge,
    formatFullName,
    isValidPhilippinePhone,
    normalizePhilippinePhone,
} from '@/lib/parish-format';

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
    const [deletingMember, setDeletingMember] = useState<Parishioner | null>(null);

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

    // New Member Form State (Structured Name, Personal, Contact, Residential)
    const [newFirstName, setNewFirstName] = useState('');
    const [newMiddleName, setNewMiddleName] = useState('');
    const [newLastName, setNewLastName] = useState('');
    const [newNameExtension, setNewNameExtension] = useState('');
    const [newCustomExtension, setNewCustomExtension] = useState('');
    const [newPreferredName, setNewPreferredName] = useState('');
    const [newZone, setNewZone] = useState<ZoneType>('Zone 1');
    const [newGkk, setNewGkk] = useState<string>(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
    const [newMinistry, setNewMinistry] = useState<MinistryType>('None');
    const [newEmail, setNewEmail] = useState('');
    const [newPhone, setNewPhone] = useState('');
    const [newAltPhone, setNewAltPhone] = useState('');
    const [newEmergencyName, setNewEmergencyName] = useState('');
    const [newEmergencyPhone, setNewEmergencyPhone] = useState('');
    const [newEmergencyRel, setNewEmergencyRel] = useState('');
    const [newPin, setNewPin] = useState('');
    const [newDob, setNewDob] = useState('');
    const [newGender, setNewGender] = useState('');
    const [newCivilStatus, setNewCivilStatus] = useState('');
    const [newNationality, setNewNationality] = useState('Filipino');
    const [newPlaceOfBirth, setNewPlaceOfBirth] = useState('');
    const [newOccupation, setNewOccupation] = useState('');
    const [newPreviousParish, setNewPreviousParish] = useState('');
    const [newHouseNumber, setNewHouseNumber] = useState('');
    const [newStreet, setNewStreet] = useState('');
    const [newPurokSubdivision, setNewPurokSubdivision] = useState('');
    const [newBarangay, setNewBarangay] = useState('');
    const [newMunicipalityCity, setNewMunicipalityCity] = useState('Digos City');
    const [newProvince, setNewProvince] = useState('Davao del Sur');
    const [newRegion, setNewRegion] = useState('Region XI (Davao Region)');
    const [newZipCode, setNewZipCode] = useState('8002');
    const [newAddress, setNewAddress] = useState('');
    const [newMembershipStatus, setNewMembershipStatus] = useState('Active');
    const [newPrivacyConsent, setNewPrivacyConsent] = useState(true);
    const [formError, setFormError] = useState<string | null>(null);
    const [isCreatingMember, setIsCreatingMember] = useState(false);
    const [duplicateWarnings, setDuplicateWarnings] = useState<DuplicateParishionerMatch[]>([]);
    const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);

    // Merge Duplicate State (authorized Staff / Super Admin)
    const [showMergePanel, setShowMergePanel] = useState(false);
    const [mergeSourceId, setMergeSourceId] = useState('');
    const [isMerging, setIsMerging] = useState(false);

    // Edit Member Form State
    const [editName, setEditName] = useState('');
    const [editFirstName, setEditFirstName] = useState('');
    const [editMiddleName, setEditMiddleName] = useState('');
    const [editLastName, setEditLastName] = useState('');
    const [editNameExtension, setEditNameExtension] = useState('');
    const [editCustomExtension, setEditCustomExtension] = useState('');
    const [editPreferredName, setEditPreferredName] = useState('');
    const [editZone, setEditZone] = useState<ZoneType>('Zone 1');
    const [editGkk, setEditGkk] = useState('');
    const [editMinistry, setEditMinistry] = useState<MinistryType>('None');
    const [editEmail, setEditEmail] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editAltPhone, setEditAltPhone] = useState('');
    const [editEmergencyName, setEditEmergencyName] = useState('');
    const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
    const [editEmergencyRel, setEditEmergencyRel] = useState('');
    const [editPin, setEditPin] = useState('');
    const [editDob, setEditDob] = useState('');
    const [editGender, setEditGender] = useState('');
    const [editCivilStatus, setEditCivilStatus] = useState('');
    const [editNationality, setEditNationality] = useState('');
    const [editPlaceOfBirth, setEditPlaceOfBirth] = useState('');
    const [editOccupation, setEditOccupation] = useState('');
    const [editPreviousParish, setEditPreviousParish] = useState('');
    const [editHouseNumber, setEditHouseNumber] = useState('');
    const [editStreet, setEditStreet] = useState('');
    const [editPurokSubdivision, setEditPurokSubdivision] = useState('');
    const [editBarangay, setEditBarangay] = useState('');
    const [editMunicipalityCity, setEditMunicipalityCity] = useState('');
    const [editProvince, setEditProvince] = useState('');
    const [editRegion, setEditRegion] = useState('');
    const [editZipCode, setEditZipCode] = useState('');
    const [editAddress, setEditAddress] = useState('');
    const [editMembershipStatus, setEditMembershipStatus] = useState('Active');
    const [editError, setEditError] = useState<string | null>(null);

    const resolvedNewExtension = newNameExtension === 'Other' ? newCustomExtension.trim() : newNameExtension === 'None' ? '' : newNameExtension;
    const computedNewDisplayName = formatFullName(
        newFirstName,
        newMiddleName,
        newLastName,
        newNameExtension,
        newCustomExtension,
    );
    const resolvedEditExtension = editNameExtension === 'Other' ? editCustomExtension.trim() : editNameExtension === 'None' ? '' : editNameExtension;
    const computedEditDisplayName =
        formatFullName(editFirstName, editMiddleName, editLastName, editNameExtension, editCustomExtension) || editName;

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
        setDuplicateWarnings([]);
        setDuplicateAcknowledged(false);
        setNewFirstName('');
        setNewMiddleName('');
        setNewLastName('');
        setNewNameExtension('');
        setNewCustomExtension('');
        setNewPreferredName('');
        setNewPin('');
        setNewEmail('');
        setNewPhone('');
        setNewAltPhone('');
        setNewEmergencyName('');
        setNewEmergencyPhone('');
        setNewEmergencyRel('');
        setNewZone('Zone 1');
        setNewGkk(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
        setNewMinistry('None');
        setNewDob('');
        setNewGender('');
        setNewCivilStatus('');
        setNewNationality('Filipino');
        setNewPlaceOfBirth('');
        setNewOccupation('');
        setNewPreviousParish('');
        setNewHouseNumber('');
        setNewStreet('');
        setNewPurokSubdivision('');
        setNewBarangay('');
        setNewMunicipalityCity('Digos City');
        setNewProvince('Davao del Sur');
        setNewRegion('Region XI (Davao Region)');
        setNewZipCode('8002');
        setNewAddress('');
        setNewMembershipStatus('Active');
        setNewPrivacyConsent(true);
        setShowAddModal(true);
    };

    const handleOpenEdit = (p: Parishioner) => {
        setEditingMember(p);
        setEditError(null);
        setEditName(p.name);
        setEditFirstName(p.firstName || '');
        setEditMiddleName(p.middleName || '');
        setEditLastName(p.lastName || '');
        const knownExts: string[] = NAME_EXTENSION_OPTIONS.filter((v) => v !== 'None' && v !== 'Other');
        if (p.nameExtension && !knownExts.includes(p.nameExtension)) {
            setEditNameExtension('Other');
            setEditCustomExtension(p.nameExtension);
        } else {
            setEditNameExtension(p.nameExtension || 'None');
            setEditCustomExtension('');
        }
        setEditPreferredName(p.preferredName || '');
        setEditZone(p.zone);
        setEditGkk(p.gkk || PARISH_ZONES_AND_GKKS[p.zone]?.[0] || '');
        setEditMinistry(p.ministry || 'None');
        setEditEmail(p.email || '');
        setEditPhone(p.phone || '');
        setEditAltPhone(p.alternativePhone || '');
        setEditEmergencyName(p.emergencyContactName || '');
        setEditEmergencyPhone(p.emergencyContactPhone || '');
        setEditEmergencyRel(p.emergencyContactRelationship || '');
        setEditPin(p.pin || '');
        setEditDob(p.dateOfBirth || '');
        setEditGender(p.gender || '');
        setEditCivilStatus(p.civilStatus || '');
        setEditNationality(p.nationality || '');
        setEditPlaceOfBirth(p.placeOfBirth || '');
        setEditOccupation(p.occupation || '');
        setEditPreviousParish(p.previousParish || '');
        setEditHouseNumber(p.houseNumber || '');
        setEditStreet(p.street || '');
        setEditPurokSubdivision(p.purokSubdivision || '');
        setEditBarangay(p.barangay || '');
        setEditMunicipalityCity(p.municipalityCity || '');
        setEditProvince(p.province || '');
        setEditRegion(p.region || '');
        setEditZipCode(p.zipCode || '');
        setEditAddress(p.address || '');
        setEditMembershipStatus(p.membershipStatus || 'Active');
    };

    const handleSaveEdit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingMember) return;
        setEditError(null);

        const cleanPin = editPin.replace(/\D/g, '');
        if (cleanPin && cleanPin.length !== 4) {
            setEditError('Kiosk PIN must be exactly 4 numeric digits.');
            return;
        }
        if (editPhone.trim() && !isValidPhilippinePhone(editPhone)) {
            setEditError('Contact phone must be a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).');
            return;
        }
        if (editZipCode.trim() && !/^\d{4}$/.test(editZipCode.trim())) {
            setEditError('ZIP code must be 4 numeric digits (e.g. 8002).');
            return;
        }

        const displayName = computedEditDisplayName || editName.trim();
        const emailChanged = editEmail.trim().toLowerCase() !== (editingMember.email || '').toLowerCase();
        const updated: Parishioner = {
            ...editingMember,
            name: displayName,
            firstName: editFirstName.trim() || undefined,
            middleName: editMiddleName.trim() || undefined,
            lastName: editLastName.trim() || undefined,
            nameExtension: resolvedEditExtension || undefined,
            preferredName: editPreferredName.trim() || undefined,
            zone: editZone,
            gkk: editGkk,
            ministry: editMinistry || 'None',
            email: editEmail.trim().toLowerCase(),
            phone: editPhone.trim() ? normalizePhilippinePhone(editPhone) : editPhone,
            alternativePhone: editAltPhone.trim() ? normalizePhilippinePhone(editAltPhone) : undefined,
            emergencyContactName: editEmergencyName.trim() || undefined,
            emergencyContactPhone: editEmergencyPhone.trim() ? normalizePhilippinePhone(editEmergencyPhone) : undefined,
            emergencyContactRelationship: editEmergencyRel.trim() || undefined,
            pin: cleanPin || editPin,
            dateOfBirth: editDob || null,
            gender: editGender || undefined,
            civilStatus: editCivilStatus || undefined,
            nationality: editNationality.trim() || undefined,
            placeOfBirth: editPlaceOfBirth.trim() || undefined,
            occupation: editOccupation.trim() || undefined,
            previousParish: editPreviousParish.trim() || undefined,
            houseNumber: editHouseNumber.trim() || undefined,
            street: editStreet.trim() || undefined,
            purokSubdivision: editPurokSubdivision.trim() || undefined,
            barangay: editBarangay.trim() || undefined,
            municipalityCity: editMunicipalityCity.trim() || undefined,
            province: editProvince.trim() || undefined,
            region: editRegion.trim() || undefined,
            zipCode: editZipCode.trim() || undefined,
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
        if (emailChanged) {
            setBannerMessage({
                type: 'info',
                text: `Parishioner email updated to ${editEmail}. Verification reset to Pending and fresh verification link dispatched.`,
            });
        }
    };

    const handleMergeRecord = async () => {
        if (!viewingProfile || !mergeSourceId) return;
        const source = parishioners.find((p) => p.id === mergeSourceId);
        if (!source) return;
        if (
            !confirm(
                `Merge "${source.name}" (${source.memberId}) into "${viewingProfile.name}" (${viewingProfile.memberId})?\n\nAll attendance history, ministries, appointments, events, and sacramental records will be preserved under ${viewingProfile.name}.`,
            )
        ) {
            return;
        }
        setIsMerging(true);
        try {
            const res = await apiMergeParishioners(viewingProfile.id, mergeSourceId);
            setShowMergePanel(false);
            setMergeSourceId('');
            setViewingProfile(null);
            setBannerMessage({ type: 'success', text: res.message || 'Parishioner records merged.' });
            if (onRefreshState) onRefreshState();
        } catch (err: any) {
            setBannerMessage({ type: 'error', text: err?.message || 'Unable to merge parishioner records.' });
        } finally {
            setIsMerging(false);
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
        .filter((p) => {
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();
            return (
                p.name.toLowerCase().includes(q) ||
                (p.firstName && p.firstName.toLowerCase().includes(q)) ||
                (p.middleName && p.middleName.toLowerCase().includes(q)) ||
                (p.lastName && p.lastName.toLowerCase().includes(q)) ||
                (p.preferredName && p.preferredName.toLowerCase().includes(q)) ||
                p.memberId.toLowerCase().includes(q) ||
                (p.qrToken && p.qrToken.toLowerCase().includes(q)) ||
                (p.email && p.email.toLowerCase().includes(q)) ||
                (p.gkk && p.gkk.toLowerCase().includes(q)) ||
                (p.barangay && p.barangay.toLowerCase().includes(q)) ||
                (p.householdName && p.householdName.toLowerCase().includes(q)) ||
                p.phone.includes(searchQuery)
            );
        });

    const handleCreateMember = async (e: React.FormEvent, bypassDuplicateCheck = false) => {
        e.preventDefault();
        setFormError(null);

        const fName = newFirstName.trim();
        const mName = newMiddleName.trim();
        const lName = newLastName.trim();
        const ext = resolvedNewExtension;
        const trimmedName = computedNewDisplayName;
        const trimmedGkk = (newGkk || '').trim();
        const cleanPin = newPin.replace(/\D/g, '');
        const cleanEmail = newEmail.trim().toLowerCase();

        // 1. Structured Name validation
        const nameRegex = /^[\p{L}\s'.-]+$/u;
        if (!fName) {
            setFormError('First Name is required.');
            return;
        }
        if (!nameRegex.test(fName)) {
            setFormError('First Name may only contain letters, spaces, hyphens, apostrophes, or periods.');
            return;
        }
        if (mName && !nameRegex.test(mName)) {
            setFormError('Middle Name contains invalid characters.');
            return;
        }
        if (!lName) {
            setFormError('Last Name is required.');
            return;
        }
        if (!nameRegex.test(lName)) {
            setFormError('Last Name may only contain letters, spaces, hyphens, apostrophes, or periods.');
            return;
        }
        if (!newZone || !trimmedGkk) {
            setFormError('Pastoral Zone and GKK Chapel Community are required.');
            return;
        }

        // 2. 4-digit PIN check
        if (cleanPin.length !== 4) {
            setFormError(`4-Digit PIN must be exactly 4 numeric digits (currently ${cleanPin.length}).`);
            return;
        }

        // 3. Philippine mobile phone validation (supports 09XXXXXXXXX and +639XXXXXXXXX)
        if (!newPhone.trim() || !isValidPhilippinePhone(newPhone)) {
            setFormError('Contact phone must be a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).');
            return;
        }
        const normalizedPhone = normalizePhilippinePhone(newPhone);

        if (newAltPhone.trim() && !isValidPhilippinePhone(newAltPhone)) {
            setFormError('Alternative phone must be a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).');
            return;
        }
        if (newEmergencyPhone.trim() && !isValidPhilippinePhone(newEmergencyPhone)) {
            setFormError('Emergency contact phone must be a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).');
            return;
        }

        // 4. Email validation
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i;
        if (!cleanEmail || !emailRegex.test(cleanEmail)) {
            setFormError('Please enter a valid email address.');
            return;
        }

        // 5. Date of birth & ZIP validation
        if (newDob && newDob > new Date().toISOString().split('T')[0]) {
            setFormError('Date of Birth cannot be in the future.');
            return;
        }
        if (newZipCode.trim() && !/^\d{4}$/.test(newZipCode.trim())) {
            setFormError('ZIP code must be 4 numeric digits (e.g. 8002).');
            return;
        }

        // 6. Intelligent Duplicate Parishioner Detection before creation
        if (!bypassDuplicateCheck && !duplicateAcknowledged) {
            setIsCreatingMember(true);
            try {
                const dupRes = await apiCheckDuplicates({
                    first_name: fName,
                    middle_name: mName || undefined,
                    last_name: lName,
                    name_extension: ext || undefined,
                    date_of_birth: newDob || undefined,
                    phone: normalizedPhone,
                    email: cleanEmail,
                });
                if (dupRes.matches && dupRes.matches.length > 0) {
                    setDuplicateWarnings(dupRes.matches);
                    setIsCreatingMember(false);
                    return;
                }
            } catch {
                // Non-blocking fallback if duplicate endpoint fails transiently
            } finally {
                setIsCreatingMember(false);
            }
        }

        const nextNum = parishioners.length + 1;
        const newMember: Parishioner = {
            id: `par-${Date.now()}`,
            memberId: `FAT-2026-${String(nextNum).padStart(3, '0')}`,
            name: trimmedName,
            firstName: fName,
            middleName: mName || undefined,
            lastName: lName,
            nameExtension: ext || undefined,
            preferredName: newPreferredName.trim() || undefined,
            pin: cleanPin,
            zone: newZone,
            gkk: trimmedGkk,
            ministry: newMinistry || 'None',
            email: cleanEmail,
            phone: normalizedPhone,
            alternativePhone: newAltPhone.trim() ? normalizePhilippinePhone(newAltPhone) : undefined,
            emergencyContactName: newEmergencyName.trim() || undefined,
            emergencyContactPhone: newEmergencyPhone.trim() ? normalizePhilippinePhone(newEmergencyPhone) : undefined,
            emergencyContactRelationship: newEmergencyRel.trim() || undefined,
            dateOfBirth: newDob || null,
            gender: newGender || undefined,
            civilStatus: newCivilStatus || undefined,
            nationality: newNationality.trim() || undefined,
            placeOfBirth: newPlaceOfBirth.trim() || undefined,
            occupation: newOccupation.trim() || undefined,
            previousParish: newPreviousParish.trim() || undefined,
            houseNumber: newHouseNumber.trim() || undefined,
            street: newStreet.trim() || undefined,
            purokSubdivision: newPurokSubdivision.trim() || undefined,
            barangay: newBarangay.trim() || undefined,
            municipalityCity: newMunicipalityCity.trim() || undefined,
            province: newProvince.trim() || undefined,
            region: newRegion.trim() || undefined,
            zipCode: newZipCode.trim() || undefined,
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
            setDuplicateWarnings([]);
            setDuplicateAcknowledged(false);
            setNewFirstName('');
            setNewMiddleName('');
            setNewLastName('');
            setNewNameExtension('');
            setNewCustomExtension('');
            setNewPreferredName('');
            setNewPin('');
            setNewEmail('');
            setNewPhone('');
            setNewAltPhone('');
            setNewEmergencyName('');
            setNewEmergencyPhone('');
            setNewEmergencyRel('');
            setNewZone('Zone 1');
            setNewGkk(PARISH_ZONES_AND_GKKS['Zone 1'][0]);
            setNewMinistry('None');
            setNewDob('');
            setNewGender('');
            setNewCivilStatus('');
            setNewNationality('Filipino');
            setNewPlaceOfBirth('');
            setNewOccupation('');
            setNewPreviousParish('');
            setNewHouseNumber('');
            setNewStreet('');
            setNewPurokSubdivision('');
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

    return (
        <div className="space-y-6">
            {/* Header with Add, Import & Export Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-extrabold text-slate-900 font-serif tracking-tight">
                        Parishioners
                    </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href="/api/parish/parishioners/export"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition-all"
                    >
                        <Download className="size-3.5 text-emerald-600" />
                        <span>Export CSV</span>
                    </a>
                    {canRegister && (
                        <>
                            <button
                                type="button"
                                onClick={() => setShowImportModal(true)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition-all cursor-pointer"
                            >
                                <Upload className="size-3.5 text-indigo-600" />
                                <span>Import CSV</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenAddModal}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#15284b] hover:bg-[#1d396a] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-all cursor-pointer"
                            >
                                <UserPlus className="size-4" />
                                <span>Register New Parishioner</span>
                            </button>
                        </>
                    )}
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

            {/* Filter Bar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-3 size-4 text-slate-500" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by name, member ID, GKK, phone, or PIN..."
                        style={{ color: '#000000', WebkitTextFillColor: '#000000', backgroundColor: '#ffffff', opacity: 1 }}
                        className="w-full rounded-xl border border-slate-300 !bg-white pl-9 pr-4 py-2.5 text-sm !text-black placeholder:!text-slate-500 font-medium focus:border-[#340299] focus:outline-hidden focus:ring-2 focus:ring-[#340299]/20 transition-all"
                    />
                </div>

                {/* Filter Dropdowns */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    {/* Status filter: All, Active, Archived */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Status:
                        </label>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Active' | 'Archived')}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                        >
                            <option value="All">All Members</option>
                            <option value="Active">Active Only</option>
                            <option value="Archived">Archived Only</option>
                        </select>
                    </div>

                    {/* Zone Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Zone:
                        </label>
                        <select
                            value={selectedZone}
                            onChange={(e) => {
                                setSelectedZone(e.target.value);
                                setSelectedGkk('All');
                            }}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                        >
                            <option value="All">All Zones (1-5)</option>
                            {zones.map((z) => (
                                <option key={z} value={z}>
                                    {z}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* GKK Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            GKK:
                        </label>
                        <select
                            value={selectedGkk}
                            onChange={(e) => setSelectedGkk(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden max-w-[170px] sm:max-w-[200px] truncate cursor-pointer"
                        >
                            <option value="All">All 24 GKKs</option>
                            {selectedZone !== 'All'
                                ? (PARISH_ZONES_AND_GKKS[selectedZone as ZoneType] || []).map((g) => (
                                      <option key={g} value={g}>
                                          {g}
                                      </option>
                                  ))
                                : Object.entries(PARISH_ZONES_AND_GKKS).flatMap(([z, list]) =>
                                      list.map((g) => (
                                          <option key={g} value={g}>
                                              {z}: {g}
                                          </option>
                                      ))
                                  )}
                        </select>
                    </div>

                    {/* Ministry Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Ministry:
                        </label>
                        <select
                            value={selectedMinistry}
                            onChange={(e) => setSelectedMinistry(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden max-w-[150px] sm:max-w-none truncate cursor-pointer"
                        >
                            <option value="All">All Ministries</option>
                            {ministries.map((m) => (
                                <option key={m} value={m}>
                                    {m === 'None' ? 'General Parishioner (None)' : m}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Barangay Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Barangay:
                        </label>
                        <select
                            value={barangayFilter}
                            onChange={(e) => setBarangayFilter(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden max-w-[150px] truncate cursor-pointer"
                        >
                            <option value="All">All Barangays</option>
                            {availableBarangays.map((b) => (
                                <option key={b} value={b}>
                                    {b}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Age Group Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Age Group:
                        </label>
                        <select
                            value={ageGroupFilter}
                            onChange={(e) => setAgeGroupFilter(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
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

                    {/* Gender Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Gender:
                        </label>
                        <select
                            value={genderFilter}
                            onChange={(e) => setGenderFilter(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                        >
                            <option value="All">All Genders</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                    </div>

                    {/* Membership Status Filter */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                            Membership:
                        </label>
                        <select
                            value={membershipStatusFilter}
                            onChange={(e) => setMembershipStatusFilter(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Transferred">Transferred</option>
                            <option value="Deceased">Deceased</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Parishioners Mobile Cards (< md) + Desktop Table (>= md) */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                {/* Mobile Card List (Zero horizontal overflow on phones) */}
                <div className="md:hidden divide-y divide-slate-100">
                    {filtered.length === 0 ? (
                        <div className="py-10 px-4 text-center text-slate-400 text-xs">
                            <Users className="size-8 mx-auto text-slate-300 mb-2" />
                            <p className="font-semibold text-slate-600">No parishioners found.</p>
                        </div>
                    ) : (
                        filtered.map((p) => {
                            const isActive = p.isActive !== false;
                            return (
                                <div key={`m-${p.id}`} className={`p-4 space-y-2.5 text-xs ${!isActive ? 'opacity-60 bg-slate-50/50' : ''}`}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="size-9 rounded-full bg-[#15284b] text-white flex items-center justify-center font-bold text-xs shrink-0">
                                                {p.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-slate-900 truncate">{p.name}</div>
                                                <div className="text-[11px] font-mono text-slate-500">
                                                    {p.memberId} &bull; PIN: {p.pin}
                                                </div>
                                            </div>
                                        </div>
                                        {renderVerificationBadge(p)}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                                            {!p.ministry || p.ministry === 'None' ? 'General Parishioner' : p.ministry}
                                        </span>
                                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-900 font-medium">
                                            {p.zone} &bull; {p.gkk || 'Unassigned'}
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">
                                        {p.phone} &bull; {p.email}
                                    </div>
                                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                                        <button
                                            type="button"
                                            onClick={() => setViewingProfile(p)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                                        >
                                            <Eye className="size-3.5" /> Profile
                                        </button>
                                        {canPrintPass && (
                                            <button
                                                type="button"
                                                onClick={() => setViewingIdCard(p)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                                            >
                                                <IdCard className="size-3.5" /> ID Pass
                                            </button>
                                        )}
                                        {canEdit && (
                                            <button
                                                type="button"
                                                onClick={() => handleOpenEdit(p)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 cursor-pointer"
                                            >
                                                <Edit2 className="size-3.5" /> Edit
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Desktop / Tablet Full Data Table */}
                <div className="hidden md:block overflow-x-auto w-full">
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
                                        <p className="font-semibold text-slate-600">No parishioners found.</p>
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
                                filtered.map((p) => {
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

                <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
                    <span>
                        Total Registered: <strong>{parishioners.length}</strong> parishioners ({parishioners.filter((p) => p.isActive !== false).length} Active, {parishioners.filter((p) => p.isActive === false).length} Archived)
                    </span>
                    <span>Diocese of Digos &bull; Our Lady of Fatima Parish</span>
                </div>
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
                                    {viewingIdCard.qrToken && (
                                        <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-white/10 border border-amber-400/30 px-2 py-1">
                                            <QrCode className="size-3.5 text-amber-300 shrink-0" />
                                            <span className="font-mono text-[9px] text-amber-100 truncate">
                                                {viewingIdCard.qrToken}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => navigator.clipboard?.writeText(viewingIdCard.qrToken || '')}
                                                className="ml-auto text-amber-300 hover:text-white cursor-pointer print:hidden"
                                                title="Copy QR Attendance Code"
                                            >
                                                <Copy className="size-3" />
                                            </button>
                                        </div>
                                    )}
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
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base font-serif">Edit Parishioner</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingMember(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                            {editError && (
                                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-rose-800 font-semibold">
                                    {editError}
                                </div>
                            )}

                            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Name Information</span>
                                    {computedEditDisplayName && (
                                        <span className="text-[11px] font-semibold text-[#15284b]">{computedEditDisplayName}</span>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">First Name</label>
                                        <input
                                            type="text"
                                            value={editFirstName}
                                            onChange={(e) => setEditFirstName(e.target.value)}
                                            placeholder="First name"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 font-semibold text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Middle Name (Optional)</label>
                                        <input
                                            type="text"
                                            value={editMiddleName}
                                            onChange={(e) => setEditMiddleName(e.target.value)}
                                            placeholder="Optional"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Last Name</label>
                                        <input
                                            type="text"
                                            value={editLastName}
                                            onChange={(e) => setEditLastName(e.target.value)}
                                            placeholder="Last name"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 font-semibold text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Extension / Preferred Name</label>
                                        <div className="flex gap-2">
                                            <select
                                                value={editNameExtension}
                                                onChange={(e) => setEditNameExtension(e.target.value)}
                                                className="w-24 rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                            >
                                                {NAME_EXTENSION_OPTIONS.map((opt) => (
                                                    <option key={opt} value={opt === 'None' ? '' : opt}>{opt}</option>
                                                ))}
                                            </select>
                                            <input
                                                type="text"
                                                value={editNameExtension === 'Other' ? editCustomExtension : editPreferredName}
                                                onChange={(e) =>
                                                    editNameExtension === 'Other'
                                                        ? setEditCustomExtension(e.target.value)
                                                        : setEditPreferredName(e.target.value)
                                                }
                                                placeholder={editNameExtension === 'Other' ? 'Custom suffix' : 'Nickname (optional)'}
                                                className="flex-1 rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Zone</label>
                                    <select
                                        value={editZone}
                                        onChange={(e) => {
                                            const newZ = e.target.value as ZoneType;
                                            setEditZone(newZ);
                                            setEditGkk(PARISH_ZONES_AND_GKKS[newZ]?.[0] || '');
                                        }}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {zones.map((z) => (
                                            <option key={z} value={z}>
                                                {z}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">GKK Community</label>
                                    <select
                                        value={editGkk}
                                        onChange={(e) => setEditGkk(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {(PARISH_ZONES_AND_GKKS[editZone] || []).map((g) => (
                                            <option key={g} value={g}>
                                                {g}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Ministry (Optional)</label>
                                    <select
                                        value={editMinistry}
                                        onChange={(e) => setEditMinistry(e.target.value as MinistryType)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {ministries.map((m) => (
                                            <option key={m} value={m}>
                                                {m === 'None' ? 'None (General Parishioner)' : m}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Kiosk PIN (4 Digits)</label>
                                    <input
                                        type="text"
                                        maxLength={4}
                                        value={editPin}
                                        onChange={(e) => setEditPin(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-mono font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Date of Birth</label>
                                    <input
                                        type="date"
                                        value={editDob}
                                        onChange={(e) => setEditDob(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Gender</label>
                                    <select
                                        value={editGender}
                                        onChange={(e) => setEditGender(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="">Unspecified</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Prefer not to say">Prefer not to say</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Civil Status</label>
                                    <select
                                        value={editCivilStatus}
                                        onChange={(e) => setEditCivilStatus(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="">Unspecified</option>
                                        <option value="Single">Single</option>
                                        <option value="Married">Married</option>
                                        <option value="Widowed">Widowed</option>
                                        <option value="Separated">Separated</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Barangay</label>
                                    <input
                                        type="text"
                                        list="digos-barangays-list"
                                        placeholder="Brgy. Tres de Mayo"
                                        value={editBarangay}
                                        onChange={(e) => setEditBarangay(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Membership Status</label>
                                    <select
                                        value={editMembershipStatus}
                                        onChange={(e) => setEditMembershipStatus(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="Active">Active</option>
                                        <option value="Inactive">Inactive</option>
                                        <option value="Transferred">Transferred</option>
                                        <option value="Deceased">Deceased</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Municipality / City</label>
                                    <input
                                        type="text"
                                        value={editMunicipalityCity}
                                        onChange={(e) => setEditMunicipalityCity(e.target.value)}
                                        placeholder="Digos City"
                                        className="w-full rounded-xl border border-slate-300 p-2 text-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Province</label>
                                    <input
                                        type="text"
                                        value={editProvince}
                                        onChange={(e) => setEditProvince(e.target.value)}
                                        placeholder="Davao del Sur"
                                        className="w-full rounded-xl border border-slate-300 p-2 text-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">ZIP Code</label>
                                    <input
                                        type="text"
                                        maxLength={4}
                                        value={editZipCode}
                                        onChange={(e) => setEditZipCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                        placeholder="8002"
                                        className="w-full rounded-xl border border-slate-300 p-2 font-mono text-slate-900"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Street / Purok / House No.</label>
                                <input
                                    type="text"
                                    placeholder="Purok / Street / House No."
                                    value={editAddress}
                                    onChange={(e) => setEditAddress(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Email</label>
                                    <input
                                        type="email"
                                        value={editEmail}
                                        onChange={(e) => setEditEmail(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Phone (09... or +639...)</label>
                                    <input
                                        type="tel"
                                        value={editPhone}
                                        onChange={(e) => setEditPhone(e.target.value)}
                                        placeholder="09171234567"
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-mono text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Emergency Contact</label>
                                    <input
                                        type="text"
                                        value={editEmergencyName}
                                        onChange={(e) => setEditEmergencyName(e.target.value)}
                                        placeholder="Contact person"
                                        className="w-full rounded-xl border border-slate-300 p-2 text-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Emergency Phone</label>
                                    <input
                                        type="tel"
                                        value={editEmergencyPhone}
                                        onChange={(e) => setEditEmergencyPhone(e.target.value)}
                                        placeholder="09..."
                                        className="w-full rounded-xl border border-slate-300 p-2 font-mono text-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Relationship</label>
                                    <input
                                        type="text"
                                        value={editEmergencyRel}
                                        onChange={(e) => setEditEmergencyRel(e.target.value)}
                                        placeholder="Spouse / Parent"
                                        className="w-full rounded-xl border border-slate-300 p-2 text-slate-900"
                                    />
                                </div>
                            </div>

                            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setEditingMember(null)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer font-bold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer font-bold"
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
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <h3 className="font-bold text-slate-900 text-base font-serif">Register New Parishioner</h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAddModal(false);
                                    setFormError(null);
                                }}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
                        </div>

                        {/* Validation Error Alert Banner */}
                        {formError && (
                            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in">
                                <AlertCircle className="size-4.5 text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                    <div className="font-bold text-rose-900">Validation Error</div>
                                    <div className="mt-0.5 font-medium">{formError}</div>
                                </div>
                            </div>
                        )}

                        {/* Intelligent Duplicate Parishioner Warning */}
                        {duplicateWarnings.length > 0 && (
                            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 space-y-2.5">
                                <div className="flex items-start gap-2">
                                    <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        <div className="font-bold">Possible Duplicate Parishioner Detected</div>
                                        <div className="text-[11px] text-amber-800">
                                            Review matching records before registering a new profile.
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    {duplicateWarnings.map((m) => (
                                        <div key={m.id} className="rounded-xl bg-white border border-amber-200 px-3 py-2 flex items-center justify-between gap-2">
                                            <div>
                                                <div className="font-bold text-slate-900">
                                                    {m.name} <span className="font-mono text-[10px] text-slate-500">({m.memberId})</span>
                                                </div>
                                                <div className="text-[10px] text-slate-600">
                                                    {m.reasons.join(' • ')}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const existing = parishioners.find((p) => p.id === m.id);
                                                    if (existing) {
                                                        setShowAddModal(false);
                                                        setViewingProfile(existing);
                                                    }
                                                }}
                                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                                            >
                                                View
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex justify-end gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => setDuplicateWarnings([])}
                                        className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-900 cursor-pointer"
                                    >
                                        Edit Details
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(ev) => {
                                            setDuplicateAcknowledged(true);
                                            handleCreateMember(ev as unknown as React.FormEvent, true);
                                        }}
                                        className="rounded-lg bg-[#15284b] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                                    >
                                        Different Person — Register Anyway
                                    </button>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleCreateMember} className="space-y-4 text-xs">
                            {/* Structured Name Fields */}
                            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                                        Name Information
                                    </span>
                                    {computedNewDisplayName && (
                                        <span className="text-[11px] font-bold text-[#15284b] truncate">
                                            {computedNewDisplayName}
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">
                                            First Name <span className="text-rose-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Juan"
                                            value={newFirstName}
                                            onChange={(e) => {
                                                setNewFirstName(e.target.value);
                                                setDuplicateWarnings([]);
                                                setDuplicateAcknowledged(false);
                                                if (formError) setFormError(null);
                                            }}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#15284b]"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Middle Name (Optional)</label>
                                        <input
                                            type="text"
                                            placeholder="Santos"
                                            value={newMiddleName}
                                            onChange={(e) => setNewMiddleName(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#15284b]"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">
                                            Last Name <span className="text-rose-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Dela Cruz"
                                            value={newLastName}
                                            onChange={(e) => {
                                                setNewLastName(e.target.value);
                                                setDuplicateWarnings([]);
                                                setDuplicateAcknowledged(false);
                                                if (formError) setFormError(null);
                                            }}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#15284b]"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block font-bold text-slate-700 mb-1">Extension</label>
                                            <select
                                                value={newNameExtension}
                                                onChange={(e) => setNewNameExtension(e.target.value)}
                                                className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                            >
                                                {NAME_EXTENSION_OPTIONS.map((opt) => (
                                                    <option key={opt} value={opt === 'None' ? '' : opt}>{opt}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block font-bold text-slate-700 mb-1">
                                                {newNameExtension === 'Other' ? 'Specify Suffix' : 'Nickname'}
                                            </label>
                                            <input
                                                type="text"
                                                placeholder={newNameExtension === 'Other' ? 'e.g. V' : 'Optional'}
                                                value={newNameExtension === 'Other' ? newCustomExtension : newPreferredName}
                                                onChange={(e) =>
                                                    newNameExtension === 'Other'
                                                        ? setNewCustomExtension(e.target.value)
                                                        : setNewPreferredName(e.target.value)
                                                }
                                                className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Zone & GKK */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">
                                        Pastoral Zone <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        value={newZone}
                                        required
                                        onChange={(e) => handleZoneChange(e.target.value as ZoneType)}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#15284b]"
                                    >
                                        {zones.map((z) => (
                                            <option key={z} value={z}>
                                                {z}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">
                                        GKK Chapel Community <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        value={newGkk}
                                        required
                                        onChange={(e) => {
                                            setNewGkk(e.target.value);
                                            if (formError) setFormError(null);
                                        }}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#15284b]"
                                    >
                                        {(PARISH_ZONES_AND_GKKS[newZone] || []).map((g) => (
                                            <option key={g} value={g}>
                                                {g}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Ministry & 4-Digit PIN */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">
                                        Assigned Ministry
                                    </label>
                                    <select
                                        value={newMinistry}
                                        onChange={(e) => {
                                            setNewMinistry(e.target.value as MinistryType);
                                            if (formError) setFormError(null);
                                        }}
                                        className="w-full rounded-xl border border-slate-300 p-2.5 font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#15284b]"
                                    >
                                        {ministries.map((m) => (
                                            <option key={m} value={m}>
                                                {m === 'None' ? 'None (General Parishioner)' : m}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="block font-bold text-slate-700">
                                            4-Digit PIN <span className="text-rose-500">*</span>
                                        </label>
                                        <span className={`text-[10px] font-mono font-bold ${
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
                                        placeholder="1234"
                                        value={newPin}
                                        onChange={(e) => {
                                            const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                                            setNewPin(val);
                                            if (formError) setFormError(null);
                                        }}
                                        className={`w-full rounded-xl border p-2.5 font-mono font-bold text-slate-900 focus:outline-hidden focus:ring-2 ${
                                            newPin.length === 4
                                                ? 'border-emerald-500 focus:ring-emerald-500/20'
                                                : 'border-slate-300 focus:ring-[#15284b]'
                                        }`}
                                    />
                                </div>
                            </div>

                            {/* Contact Details: Email & 11-digit phone */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">
                                        Email Address <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        placeholder="parishioner@example.com"
                                        value={newEmail}
                                        onChange={(e) => {
                                            setNewEmail(e.target.value.trim());
                                            if (formError) setFormError(null);
                                        }}
                                        className={`w-full rounded-xl border p-2.5 text-slate-900 focus:outline-hidden focus:ring-2 ${
                                            /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(newEmail)
                                                ? 'border-emerald-500 focus:ring-emerald-500/20'
                                                : 'border-slate-300 focus:ring-[#15284b]'
                                        }`}
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="block font-bold text-slate-700">
                                            Contact Phone <span className="text-rose-500">*</span>
                                        </label>
                                        <span className={`text-[10px] font-mono font-bold ${
                                            isValidPhilippinePhone(newPhone)
                                                ? 'text-emerald-600'
                                                : newPhone.length > 0
                                                ? 'text-amber-600'
                                                : 'text-slate-400'
                                        }`}>
                                            {isValidPhilippinePhone(newPhone) ? 'Valid PH' : '09... / +639...'}
                                        </span>
                                    </div>
                                    <input
                                        type="tel"
                                        maxLength={14}
                                        required
                                        placeholder="09171234567 or +639171234567"
                                        value={newPhone}
                                        onChange={(e) => {
                                            const val = e.target.value.replace(/[^\d+]/g, '').slice(0, 14);
                                            setNewPhone(val);
                                            if (formError) setFormError(null);
                                        }}
                                        className={`w-full rounded-xl border p-2.5 font-mono text-slate-900 focus:outline-hidden focus:ring-2 ${
                                            isValidPhilippinePhone(newPhone)
                                                ? 'border-emerald-500 focus:ring-emerald-500/20'
                                                : 'border-slate-300 focus:ring-[#15284b]'
                                        }`}
                                    />
                                </div>
                            </div>

                            {/* Extended Parishioner Profile (Personal, Emergency & Structured Address) */}
                            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                                    Personal &amp; Residential Profile (Optional)
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="font-bold text-slate-700">Date of Birth</label>
                                            {calculateAge(newDob) !== null && (
                                                <span className="text-[10px] font-bold text-[#15284b]">
                                                    Age: {calculateAge(newDob)}
                                                </span>
                                            )}
                                        </div>
                                        <input
                                            type="date"
                                            max={new Date().toISOString().split('T')[0]}
                                            value={newDob}
                                            onChange={(e) => setNewDob(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Sex / Gender</label>
                                        <select
                                            value={newGender}
                                            onChange={(e) => setNewGender(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        >
                                            <option value="">Select...</option>
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                            <option value="Prefer not to say">Prefer not to say</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Civil Status</label>
                                        <select
                                            value={newCivilStatus}
                                            onChange={(e) => setNewCivilStatus(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        >
                                            <option value="">Select...</option>
                                            <option value="Single">Single</option>
                                            <option value="Married">Married</option>
                                            <option value="Widowed">Widowed</option>
                                            <option value="Separated">Separated</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Nationality</label>
                                        <input
                                            type="text"
                                            value={newNationality}
                                            onChange={(e) => setNewNationality(e.target.value)}
                                            placeholder="Filipino"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Place of Birth</label>
                                        <input
                                            type="text"
                                            value={newPlaceOfBirth}
                                            onChange={(e) => setNewPlaceOfBirth(e.target.value)}
                                            placeholder="Digos City"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Occupation</label>
                                        <input
                                            type="text"
                                            value={newOccupation}
                                            onChange={(e) => setNewOccupation(e.target.value)}
                                            placeholder="Optional"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">House / Lot No.</label>
                                        <input
                                            type="text"
                                            value={newHouseNumber}
                                            onChange={(e) => setNewHouseNumber(e.target.value)}
                                            placeholder="Lot 4 Blk 2"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Street</label>
                                        <input
                                            type="text"
                                            value={newStreet}
                                            onChange={(e) => setNewStreet(e.target.value)}
                                            placeholder="Rizal Ave."
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Purok / Subdivision</label>
                                        <input
                                            type="text"
                                            value={newPurokSubdivision}
                                            onChange={(e) => setNewPurokSubdivision(e.target.value)}
                                            placeholder="Purok 3"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Barangay</label>
                                        <input
                                            type="text"
                                            list="digos-barangays-list"
                                            placeholder="Tres de Mayo"
                                            value={newBarangay}
                                            onChange={(e) => setNewBarangay(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Municipality / City</label>
                                        <input
                                            type="text"
                                            value={newMunicipalityCity}
                                            onChange={(e) => setNewMunicipalityCity(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Province</label>
                                        <input
                                            type="text"
                                            value={newProvince}
                                            onChange={(e) => setNewProvince(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div className="sm:col-span-2">
                                        <label className="block font-bold text-slate-700 mb-1">Region</label>
                                        <select
                                            value={newRegion}
                                            onChange={(e) => setNewRegion(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        >
                                            <option value="">Select Region...</option>
                                            {PHILIPPINE_REGIONS.map((r) => (
                                                <option key={r} value={r}>{r}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">ZIP Code</label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={4}
                                            value={newZipCode}
                                            onChange={(e) => setNewZipCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                            placeholder="8002"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 font-mono text-slate-900"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-200/70">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Emergency Contact</label>
                                        <input
                                            type="text"
                                            value={newEmergencyName}
                                            onChange={(e) => setNewEmergencyName(e.target.value)}
                                            placeholder="Full name"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Emergency Phone</label>
                                        <input
                                            type="tel"
                                            value={newEmergencyPhone}
                                            onChange={(e) => setNewEmergencyPhone(e.target.value.replace(/[^\d+]/g, '').slice(0, 14))}
                                            placeholder="09..."
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 font-mono text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Relationship</label>
                                        <input
                                            type="text"
                                            value={newEmergencyRel}
                                            onChange={(e) => setNewEmergencyRel(e.target.value)}
                                            placeholder="Spouse / Parent"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Previous Parish (If transferee)</label>
                                        <input
                                            type="text"
                                            value={newPreviousParish}
                                            onChange={(e) => setNewPreviousParish(e.target.value)}
                                            placeholder="Optional"
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-700 mb-1">Membership Status</label>
                                        <select
                                            value={newMembershipStatus}
                                            onChange={(e) => setNewMembershipStatus(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900"
                                        >
                                            <option value="Active">Active</option>
                                            <option value="Inactive">Inactive</option>
                                            <option value="Transferred">Transferred</option>
                                        </select>
                                    </div>
                                </div>

                                <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-slate-600">
                                    <input
                                        type="checkbox"
                                        checked={newPrivacyConsent}
                                        onChange={(e) => setNewPrivacyConsent(e.target.checked)}
                                        className="mt-0.5 rounded border-slate-300 text-[#15284b]"
                                    />
                                    <span>
                                        Data Privacy Consent (RA 10173)
                                    </span>
                                </label>
                            </div>

                            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAddModal(false);
                                        setFormError(null);
                                    }}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer font-bold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCreatingMember}
                                    className="px-5 py-2 rounded-xl bg-[#15284b] text-white hover:bg-[#1d396a] disabled:opacity-60 cursor-pointer font-bold shadow-xs transition-all"
                                >
                                    {isCreatingMember ? 'Registering & Sending Email...' : 'Register Parishioner'}
                                </button>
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

                                <div className="text-[11px] text-amber-900/85">
                                    Verify at{' '}
                                    <a
                                        href="/parish/verify-code"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline font-bold text-amber-950 inline-flex items-center gap-0.5"
                                    >
                                        /parish/verify-code <ExternalLink className="size-3" />
                                    </a>{' '}
                                    or click <strong>Verify Now</strong>.
                                </div>
                            </div>
                        )}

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
                            <h3 className="font-bold text-slate-900 text-base font-serif">Correct Email Address</h3>
                            <button
                                type="button"
                                onClick={() => setCorrectingMember(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="size-4.5" />
                            </button>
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
                                    placeholder="parishioner@example.com"
                                    value={correctedEmailInput}
                                    onChange={(e) => {
                                        setCorrectedEmailInput(e.target.value);
                                        if (correctEmailError) setCorrectEmailError(null);
                                    }}
                                    className="w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                />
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

            {/* Full Parishioner Profile Modal */}
            {viewingProfile && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="size-11 rounded-2xl bg-[#15284b] text-amber-300 flex items-center justify-center font-black text-base font-serif">
                                    {viewingProfile.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base font-serif">
                                        {viewingProfile.name}
                                        {viewingProfile.preferredName && (
                                            <span className="ml-2 text-xs font-normal text-slate-500">
                                                &ldquo;{viewingProfile.preferredName}&rdquo;
                                            </span>
                                        )}
                                    </h3>
                                    <p className="text-xs text-slate-500 font-mono">
                                        {viewingProfile.memberId} &bull; {viewingProfile.membershipStatus || 'Active'}
                                        {viewingProfile.qrToken ? ` • ${viewingProfile.qrToken}` : ''}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setViewingProfile(null);
                                    setShowMergePanel(false);
                                    setMergeSourceId('');
                                }}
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
                                        ? `${viewingProfile.dateOfBirth} (${viewingProfile.age ?? computeAge(viewingProfile.dateOfBirth) ?? '?'} yrs)`
                                        : 'Not recorded'}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Gender &amp; Civil Status</div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                    {viewingProfile.gender || 'Unspecified'} &bull; {viewingProfile.civilStatus || 'Unspecified'}
                                </div>
                            </div>
                            {(viewingProfile.nationality || viewingProfile.placeOfBirth || viewingProfile.occupation) && (
                                <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80 col-span-2">
                                    <div className="text-[10px] font-bold uppercase text-slate-400">Background</div>
                                    <div className="font-semibold text-slate-900 mt-0.5">
                                        {[
                                            viewingProfile.nationality,
                                            viewingProfile.placeOfBirth ? `Born in ${viewingProfile.placeOfBirth}` : null,
                                            viewingProfile.occupation,
                                            viewingProfile.previousParish ? `Prev: ${viewingProfile.previousParish}` : null,
                                        ]
                                            .filter(Boolean)
                                            .join(' • ')}
                                    </div>
                                </div>
                            )}
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80 col-span-2">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Residential Address</div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                    {viewingProfile.address ||
                                        [
                                            viewingProfile.houseNumber,
                                            viewingProfile.street,
                                            viewingProfile.purokSubdivision,
                                            viewingProfile.barangay ? `Brgy. ${viewingProfile.barangay}` : null,
                                            viewingProfile.municipalityCity,
                                            viewingProfile.province,
                                            viewingProfile.zipCode,
                                        ]
                                            .filter(Boolean)
                                            .join(', ') ||
                                        'Not specified'}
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
                                    <span>
                                        {viewingProfile.phone}
                                        {viewingProfile.alternativePhone ? ` / ${viewingProfile.alternativePhone}` : ''} &bull;{' '}
                                        {viewingProfile.email}
                                    </span>
                                    {renderVerificationBadge(viewingProfile)}
                                </div>
                            </div>
                            {(viewingProfile.emergencyContactName || viewingProfile.emergencyContactPhone) && (
                                <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80 col-span-2">
                                    <div className="text-[10px] font-bold uppercase text-slate-400">Emergency Contact</div>
                                    <div className="font-semibold text-slate-900 mt-0.5">
                                        {viewingProfile.emergencyContactName || 'Contact'}{' '}
                                        {viewingProfile.emergencyContactRelationship ? `(${viewingProfile.emergencyContactRelationship})` : ''}
                                        {viewingProfile.emergencyContactPhone ? ` • ${viewingProfile.emergencyContactPhone}` : ''}
                                    </div>
                                </div>
                            )}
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

                        {/* Sacramental Records (Baptism, First Communion, Confirmation, Marriage) */}
                        <SacramentalRecordsPanel parishionerId={viewingProfile.id} canManage={canEdit} />

                        {/* Authorized Duplicate Record Merge */}
                        {(isSuperAdmin || canDelete) && (
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
                                        <GitMerge className="size-3.5 text-[#15284b]" />
                                        Merge Duplicate Record
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setShowMergePanel((prev) => !prev)}
                                        className="text-[11px] font-bold text-[#15284b] hover:underline cursor-pointer"
                                    >
                                        {showMergePanel ? 'Hide' : 'Select Duplicate'}
                                    </button>
                                </div>
                                {showMergePanel && (
                                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                        <select
                                            value={mergeSourceId}
                                            onChange={(e) => setMergeSourceId(e.target.value)}
                                            className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        >
                                            <option value="">Choose duplicate record to merge into this profile...</option>
                                            {parishioners
                                                .filter((p) => p.id !== viewingProfile.id && p.isActive !== false)
                                                .map((p) => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.name} ({p.memberId}) — {p.email}
                                                    </option>
                                                ))}
                                        </select>
                                        <button
                                            type="button"
                                            disabled={!mergeSourceId || isMerging}
                                            onClick={handleMergeRecord}
                                            className="rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
                                        >
                                            {isMerging ? 'Merging...' : 'Merge & Archive Duplicate'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                            <span>
                                RA 10173 Consent:{' '}
                                <strong className="text-slate-700">
                                    {viewingProfile.privacyConsentAt ? `Recorded (${new Date(viewingProfile.privacyConsentAt).toLocaleDateString()})` : 'Pending'}
                                </strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setViewingProfile(null);
                                    setShowMergePanel(false);
                                    setMergeSourceId('');
                                }}
                                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <datalist id="digos-barangays-list">
                {DIGOS_BARANGAYS.map((b) => (
                    <option key={b} value={b} />
                ))}
            </datalist>

            {/* Import Parishioners CSV Modal */}
            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base font-serif">Import Parishioners (CSV)</h3>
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
