export type MinistryType =
    | 'Altar Server'
    | 'Choir'
    | 'Lector & Commentator'
    | 'LML'
    | 'Lourdes'
    | 'Usher'
    | 'Sound & Media AV'
    | 'SocCom'
    | 'Pianist & Organist'
    | 'Extraordinary Minister of Holy Communion'
    | 'Extraordinary Minister (Lourdes)'
    | 'None';

export interface MinistryGuideline {
    ministry: MinistryType;
    defaultRequired: number;
    minRequired: number;
    maxRequired: number;
    description: string;
    rolesDetail: string;
}

export const LITURGICAL_MINISTRY_GUIDELINES: Record<string, MinistryGuideline> = {
    'Altar Server': {
        ministry: 'Altar Server',
        defaultRequired: 5,
        minRequired: 5,
        maxRequired: 11,
        description: '5 to 11 ministers',
        rolesDetail: 'A Solemn Mass requires a crucifer (cross bearer), two acolytes (candle bearers), a thurifer (for incense), a boat bearer, and often a Master of Ceremonies (MC) to coordinate liturgical movements.',
    },
    'Choir': {
        ministry: 'Choir',
        defaultRequired: 12,
        minRequired: 8,
        maxRequired: 25,
        description: '8 to 20+ members',
        rolesDetail: 'A full four-part (SATB) choir is generally utilized rather than a small vocal quartet, providing robust support for chanted propers, the Mass Ordinary, and complex hymns.',
    },
    'Lector & Commentator': {
        ministry: 'Lector & Commentator',
        defaultRequired: 3,
        minRequired: 3,
        maxRequired: 5,
        description: '3 to 5 ministers',
        rolesDetail: 'Duties are typically divided among one commentator to guide the assembly, one lector for the First Reading, and a second lector for the Second Reading and the Prayers of the Faithful.',
    },
    'LML': {
        ministry: 'LML',
        defaultRequired: 6,
        minRequired: 6,
        maxRequired: 12,
        description: '6 ministers (Normal Mass) / 12 ministers (High Mass)',
        rolesDetail: 'Lay Ministers of the Liturgy (LML) assist at the altar, assist in liturgical functions, and the reverent distribution of Holy Communion (6 for Normal Mass, 12 for High Mass).',
    },
    'Lourdes': {
        ministry: 'Lourdes',
        defaultRequired: 6,
        minRequired: 6,
        maxRequired: 8,
        description: '6 ministers (Normal Mass) / 8 ministers (High Mass)',
        rolesDetail: 'Lourdes ministers provide dedicated liturgical assistance and sanctuary support during parish Eucharistic celebrations (6 for Normal Mass, 8 for High Mass).',
    },
    'Usher': {
        ministry: 'Usher',
        defaultRequired: 3,
        minRequired: 3,
        maxRequired: 6,
        description: '3 ministers (Normal Mass) / 6 ministers (High Mass)',
        rolesDetail: 'Ushers welcome parishioners, assist in seating arrangements, guide communion processions, and maintain sanctuary order (3 for Normal Mass, 6 for High Mass).',
    },
    'Extraordinary Minister of Holy Communion': {
        ministry: 'LML',
        defaultRequired: 6,
        minRequired: 6,
        maxRequired: 12,
        description: '6 ministers (Normal Mass) / 12 ministers (High Mass)',
        rolesDetail: 'Liturgical guidelines for Lay Ministers of the Liturgy (LML) / Extraordinary Ministers.',
    },
    'Extraordinary Minister (Lourdes)': {
        ministry: 'Lourdes',
        defaultRequired: 6,
        minRequired: 6,
        maxRequired: 8,
        description: '6 ministers (Normal Mass) / 8 ministers (High Mass)',
        rolesDetail: 'Lourdes ministers provide dedicated liturgical assistance and sanctuary support.',
    },
    'Pianist & Organist': {
        ministry: 'Pianist & Organist',
        defaultRequired: 2,
        minRequired: 1,
        maxRequired: 4,
        description: '1 to 3 ministers',
        rolesDetail: '1 primary organist or pianist, frequently supported by 1 to 3 additional instrumentalists (such as strings, brass, or woodwinds) to elevate the solemnity of the music.',
    },
    'Sound & Media AV': {
        ministry: 'Sound & Media AV',
        defaultRequired: 2,
        minRequired: 2,
        maxRequired: 3,
        description: '2 technicians',
        rolesDetail: 'One technician is needed to actively mix the expanded audio inputs from the full choir and additional instruments, while a second manages slide projections or lighting adjustments.',
    },
    'SocCom': {
        ministry: 'SocCom',
        defaultRequired: 2,
        minRequired: 2,
        maxRequired: 4,
        description: '2 to 3 members',
        rolesDetail: 'Because High Masses are major parish events, they often require a dedicated photographer alongside one or two livestream operators to manage multiple camera angles for online broadcasts.',
    },
};

export type ZoneType =
    | 'Zone 1'
    | 'Zone 2'
    | 'Zone 3'
    | 'Zone 4'
    | 'Zone 5';

export interface GKK {
    id?: number;
    zone: ZoneType;
    name: string;
}

export const PARISH_ZONES_AND_GKKS: Record<ZoneType, string[]> = {
    'Zone 1': [
        'Sto. Rosario, Bandera',
        'Sto. Tomas, Balabag',
        'Sto. Niño, Bandera',
        'Sto. Niño, Mahayahay',
    ],
    'Zone 2': [
        'Sta. Catalina, Lungag',
        'San Miguel, Lungag',
        'San Roque, San Roque',
        'San Agustin, Upper Matti',
    ],
    'Zone 3': [
        'Sto. Niño, Colorado',
        'San Miguel, Colorado',
        'San Vicente Ferrer, Colorado',
        'San Isidro Labrador, Bagsak',
        'San Francisco, Colorado',
    ],
    'Zone 4': [
        'Birhen sa Guadalupe, Matti',
        'Mother of Perpetual Help, Matti',
        'Birhen sa Fatima, Matti',
        'Sto. Niño, Bliss-Matti',
        'San Vicente Ferrer, Upper Matti',
        'San Isidro, Albaracin',
    ],
    'Zone 5': [
        'San Vicente Ferrer, USA',
        'San Agustin, San Agustin',
        'Sta. Catalina, LSA',
        'Sto. Niño, Colonan-Matti',
        'San Isidro Labrador, Riverside',
    ],
};

export interface Parishioner {
    id: string;
    memberId: string; // e.g. "FAT-2026-001"
    qrToken?: string | null; // Opaque non-PII QR attendance identifier
    name: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    nameExtension?: string;
    preferredName?: string;
    pin: string;
    zone: ZoneType;
    gkk: string;
    ministry: MinistryType;
    ministries?: string[];
    email: string;
    phone: string;
    alternativePhone?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    emergencyContactRelationship?: string;
    avatarUrl?: string;
    dateOfBirth?: string | null;
    age?: number | null;
    gender?: string;
    address?: string;
    houseNumber?: string;
    street?: string;
    purokSubdivision?: string;
    barangay?: string;
    municipalityCity?: string;
    province?: string;
    region?: string;
    zipCode?: string;
    civilStatus?: string;
    nationality?: string;
    placeOfBirth?: string;
    occupation?: string;
    previousParish?: string;
    membershipStatus?: 'Active' | 'Inactive' | 'Transferred' | 'Deceased' | 'Merged' | string;
    householdId?: number | null;
    householdName?: string | null;
    householdRole?: string;
    sacramentalRecordsCount?: number;
    privacyConsentAt?: string | null;
    isActive: boolean;
    joinDate: string;
    emailVerifiedAt?: string | null;
    emailVerificationStatus?: 'pending' | 'verified' | 'delivery_failed' | 'expired';
    emailVerificationSentAt?: string | null;
    emailDeliveryFailedAt?: string | null;
    emailDeliveryError?: string | null;
    emailVerifiedAddress?: string | null;
    emailVerificationToken?: string | null;
}

export interface SacramentalRecordItem {
    id: number;
    parishioner_id: string;
    sacrament_type: 'Baptism' | 'First Communion' | 'Confirmation' | 'Marriage';
    sacrament_date?: string | null;
    church_parish?: string | null;
    certificate_number?: string | null;
    has_document: boolean;
    document_name?: string | null;
    verification_status: 'pending' | 'verified' | 'rejected';
    verified_by_name?: string | null;
    verified_at?: string | null;
    notes?: string | null;
    created_at?: string | null;
}

export interface DuplicateParishionerMatch {
    id: string;
    memberId: string;
    name: string;
    dateOfBirth?: string | null;
    phone?: string | null;
    email?: string | null;
    zone?: string | null;
    gkk?: string | null;
    ministry?: string | null;
    householdName?: string | null;
    score: number;
    confidence: 'high' | 'medium';
    reasons: string[];
}

export interface HouseholdMemberSummary {
    id: string;
    memberId: string;
    name: string;
    email?: string;
    phone?: string;
    ministry: string;
    household_role: string;
    membership_status: string;
}

export interface HouseholdRecord {
    id: number;
    household_code: string;
    family_name: string;
    representative_parishioner_id?: string | null;
    representative_name?: string | null;
    address: string;
    barangay: string;
    zone: string;
    gkk: string;
    contact_number: string;
    notes: string;
    is_active: boolean;
    members_count: number;
    members: HouseholdMemberSummary[];
}

export interface AnnouncementRecord {
    id: number;
    title: string;
    category: string;
    content: string;
    excerpt: string;
    image_url?: string | null;
    attachment_url?: string | null;
    attachment_name?: string | null;
    status: 'draft' | 'scheduled' | 'published' | 'archived';
    publication_type?: 'public_bulletin' | 'targeted';
    is_urgent: boolean;
    is_public: boolean;
    audience_type: 'all' | 'everyone' | 'parishioners' | 'staff' | 'servants' | 'ministry' | 'barangay' | 'zone' | 'users';
    target_audience?: string | null;
    target_audiences?: string[];
    published_at?: string | null;
    expires_at?: string | null;
    author_name: string;
    updated_by_name?: string | null;
    published_by_name?: string | null;
    reads_count: number;
    is_read: boolean;
    created_at?: string | null;
}

export interface PublicBulletinItem {
    id: number;
    title: string;
    category: string;
    excerpt: string;
    content: string;
    image_url?: string | null;
    attachment_url?: string | null;
    attachment_name?: string | null;
    is_urgent: boolean;
    published_at?: string | null;
    expires_at?: string | null;
    author_name: string;
}

export interface AssignablePersonnel {
    id: number;
    name: string;
    email: string;
    is_parish_priest: boolean;
    label: string;
}

export interface AppointmentTypeRecord {
    id: number;
    name: string;
    slug: string;
    description?: string;
    duration_minutes: number;
    daily_limit: number;
    requires_document: boolean;
    required_documents_note?: string | null;
    is_active: boolean;
}

export interface AppointmentRecord {
    id: number;
    reference_code: string;
    appointment_type_id: number;
    appointment_type_name: string;
    parishioner_id?: string | null;
    requester_name: string;
    requester_email?: string | null;
    requester_phone?: string | null;
    appointment_date: string;
    start_time: string;
    end_time?: string | null;
    purpose?: string | null;
    location?: string | null;
    details: string;
    has_document: boolean;
    document_name?: string | null;
    document_download_url?: string | null;
    status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'rescheduled' | 'completed' | 'cancelled';
    suggested_date?: string | null;
    suggested_time?: string | null;
    admin_notes?: string | null;
    reviewed_by_name?: string | null;
    assigned_personnel_id?: number | null;
    assigned_personnel_name?: string | null;
    assigned_personnel_is_priest?: boolean;
    assigned_staff_name?: string | null;
    assigned_at?: string | null;
    reviewed_at?: string | null;
    created_at?: string | null;
}

export interface ParishEventRecord {
    id: number;
    title: string;
    category: string;
    description: string;
    event_date: string;
    start_time: string;
    end_time?: string | null;
    location: string;
    organizer_name: string;
    participating_ministries: string[];
    audience_type?: 'all' | 'parishioners' | 'staff' | 'servants' | 'ministry';
    target_audience?: string | null;
    image_url?: string | null;
    allow_registration: boolean;
    max_participants?: number | null;
    is_public: boolean;
    status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
    participants_count: number;
    is_registered: boolean;
    participants: Array<{
        id: number;
        name: string;
        email?: string | null;
        phone?: string | null;
        status: string;
        registered_at?: string | null;
    }>;
}

export interface MinistryRecord {
    id: number;
    name: string;
    slug: string;
    description: string;
    coordinator_parishioner_id?: string | null;
    coordinator_name: string;
    meeting_schedule: string;
    is_active: boolean;
    members_count: number;
    attendance_count: number;
    members: Array<{
        id: string;
        memberId: string;
        name: string;
        zone: string;
        gkk?: string | null;
        email?: string | null;
        phone?: string | null;
        role_in_ministry: string;
        is_primary: boolean;
        joined_at?: string | null;
    }>;
}

export interface ParishAnalyticsData {
    generated_at: string;
    parishioners: {
        total: number;
        active: number;
        inactive: number;
        verified_emails: number;
        with_ministry: number;
        without_ministry: number;
        by_barangay: Array<{ label: string; count: number }>;
        by_age_group: Array<{ label: string; count: number }>;
        by_gender: Array<{ label: string; count: number }>;
        by_ministry: Array<{ label: string; count: number }>;
        monthly_trends: Array<{ month: string; count: number }>;
    };
    households: {
        total_households: number;
        parishioners_in_households: number;
        avg_household_size: number;
    };
    appointments: {
        total: number;
        pending: number;
        approved: number;
        rescheduled: number;
        completed: number;
        cancelled: number;
        rejected: number;
        by_category: Array<{ label: string; count: number }>;
    };
    activities: {
        total_events: number;
        upcoming_events: number;
        total_event_participants: number;
        total_ministries: number;
        published_announcements: number;
        attendance: {
            total_records: number;
            on_time: number;
            grace_period: number;
            late: number;
            absent: number;
            excused: number;
        };
    };
}

export interface AdminUser {
    id: string;
    name: string;
    title: string; // e.g. "Parish Priest & Administrator"
    username: string; // e.g. "@fr.larry"
    email: string;
    pin: string;
    initials: string;
    role: 'Parish Priest' | 'PPC Secretary' | 'Liturgy Coordinator' | 'Youth Coordinator' | 'Finance Officer';
    avatarColor?: string;
}

export interface MinistrySlot {
    ministry: MinistryType;
    requiredCount: number;
    assignedMemberIds: string[];
}

export interface MassCelebration {
    id: string;
    name: string; // e.g. "Sunday Dawn Mass (Misa de Gallo)"
    season: string; // e.g. "24th Sunday in Ordinary Time (Year B)"
    date: string; // "2026-09-20"
    time: string; // "06:00 AM"
    presider: string; // "Fr. Hermes 'Larry' Sabud, SM"
    language: 'Cebuano' | 'English' | 'English/Cebuano' | 'English/Tagalog';
    typeBadge: 'SUNDAY MASS' | 'ANTICIPATED MASS' | 'YOUTH MASS' | 'FEAST MASS';
    slots: MinistrySlot[];
    isActive?: boolean;
    isCompleted?: boolean;
    completedAt?: string;
}

export interface AttendanceRecord {
    id: string;
    parishionerId: string;
    parishionerName: string;
    memberId: string;
    zone: ZoneType;
    gkk: string;
    ministry: MinistryType;
    massId: string;
    massName: string;
    checkInTime: string; // e.g. "05:42 AM"
    date: string;
    status: 'On-Time' | 'Grace Period' | 'Late' | 'Excused' | 'Absent';
    method: 'Kiosk PIN' | 'Admin Manual' | 'QR Scan' | 'Parishioner Self-Report' | 'System Auto';
    notes?: string;
}

export type LiturgicalSeason =
    | 'Advent'
    | 'Christmas'
    | 'Ordinary Time'
    | 'Lent'
    | 'Holy Week'
    | 'Easter'
    | 'Pentecost';

export interface AuthUserProfile {
    id: string;
    name: string;
    email: string;
    role: string;
    pin: string;
    parishionerId?: string | null;
    adminId?: string | null;
    roles: string[];
    permissions: string[];
    isSuperAdmin?: boolean;
}

export interface ParishRole {
    id: number;
    name: string;
    guardName: string;
    isProtected: boolean;
    permissions: string[];
    usersCount: number;
}

export interface ParishPermission {
    id: number;
    name: string;
    guardName: string;
    category: string;
    module: string;
    roles: string[];
}

export interface RbacUser {
    id: string;
    name: string;
    email: string;
    pin: string;
    role: string;
    status?: string;
    roles: string[];
    parishionerId?: string | null;
    adminId?: string | null;
    memberId?: string | null;
    zone?: ZoneType | null;
    gkk?: string | null;
    ministry?: MinistryType | null;
    title?: string | null;
    isParishPriest?: boolean;
    canHandleAppointments?: boolean;
}

export interface ParishActivityLog {
    id: number;
    userName: string;
    action: string;
    module: string;
    description: string;
    ipAddress?: string;
    timestamp: string;
}

export interface ParishNotification {
    id: string;
    title: string;
    message: string;
    type: 'info' | 'warning' | 'success' | 'event';
    category?: string;
    link?: string;
    isRead: boolean;
    read_at?: string | null;
    timestamp: string;
    created_at?: string;
}

export interface ParishSystemSettings {
    parishName: string;
    diocese: string;
    liturgicalSeason: string;
    gracePeriodMinutes: number;
    lateThresholdMinutes: number;
    contactEmail: string;
    contactPhone: string;
}

export interface AutomationScheduleInfo {
    enabled: boolean;
    time?: string;
    day?: number;
    hours_before?: number;
    last_run?: string | null;
    next_run?: string | null;
}

export interface SmtpDiagnosticInfo {
    mailer: string;
    host: string;
    port: number;
    encryption: string;
    from_address: string;
    from_name: string;
    has_username: boolean;
    has_password: boolean;
    connected: boolean;
    status_message: string;
}

export interface AutomationSettingsRecord {
    id?: number;
    daily_report_enabled: boolean;
    daily_report_time: string;
    weekly_report_enabled: boolean;
    weekly_report_day: number;
    weekly_report_time: string;
    monthly_report_enabled: boolean;
    monthly_report_day: number;
    monthly_report_time: string;
    activity_reminders_enabled: boolean;
    activity_reminder_hours_before: number;
    activity_reminder_time: string;
    safe_testing_mode: boolean;
    test_email_recipient?: string | null;
    last_daily_run_at?: string | null;
    last_weekly_run_at?: string | null;
    last_monthly_run_at?: string | null;
    last_reminder_run_at?: string | null;
}

export interface AutomationRecipientRecord {
    id: number;
    user_id?: number | null;
    name: string;
    email: string;
    role_type: 'super_admin' | 'admin' | 'coordinator' | 'ministry_leader' | 'staff';
    ministry: string;
    receive_daily: boolean;
    receive_weekly: boolean;
    receive_monthly: boolean;
    receive_reminders: boolean;
    receive_admin_alerts: boolean;
    is_active: boolean;
    created_at?: string;
    user?: { id: number; name: string; email: string; role: string };
}

export interface EmailLogRecord {
    id: number;
    recipient_email: string;
    recipient_name?: string | null;
    subject: string;
    email_type: string;
    ministry?: string | null;
    status: 'queued' | 'sent' | 'failed';
    error_message?: string | null;
    metadata?: Record<string, any>;
    sent_at?: string | null;
    created_at: string;
}

export interface AutomationOverviewData {
    status: string;
    overall_status: 'Active' | 'Disabled';
    schedules: {
        daily: AutomationScheduleInfo;
        weekly: AutomationScheduleInfo;
        monthly: AutomationScheduleInfo;
        reminders: AutomationScheduleInfo;
    };
    counters: {
        total_processed: number;
        total_failed: number;
        total_queued: number;
        total_all: number;
    };
    smtp: SmtpDiagnosticInfo;
    settings: AutomationSettingsRecord;
    server_time: string;
}



