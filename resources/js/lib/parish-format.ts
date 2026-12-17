export const NAME_EXTENSION_OPTIONS = ['None', 'Jr.', 'Sr.', 'II', 'III', 'IV', 'Other'] as const;

export const PHILIPPINE_REGIONS = [
    'Region XI (Davao Region)',
    'NCR (National Capital Region)',
    'CAR (Cordillera Administrative Region)',
    'Region I (Ilocos Region)',
    'Region II (Cagayan Valley)',
    'Region III (Central Luzon)',
    'Region IV-A (CALABARZON)',
    'MIMAROPA Region',
    'Region V (Bicol Region)',
    'Region VI (Western Visayas)',
    'Region VII (Central Visayas)',
    'Region VIII (Eastern Visayas)',
    'Region IX (Zamboanga Peninsula)',
    'Region X (Northern Mindanao)',
    'Region XII (SOCCSKSARGEN)',
    'Region XIII (Caraga)',
    'BARMM (Bangsamoro)',
] as const;

export const DIGOS_BARANGAYS = [
    'Aplaya',
    'Balabag',
    'Binaton',
    'Cogon',
    'Colorado',
    'Dawis',
    'Dulangan',
    'Goma',
    'Igpit',
    'Kapatagan',
    'Kiagot',
    'Lungag',
    'Mahayahay',
    'Matti',
    'Ruparan',
    'San Agustin',
    'San Jose',
    'San Miguel',
    'San Roque',
    'Sinawilan',
    'Soong',
    'Tiguman',
    'Tres de Mayo',
    'Zone I',
    'Zone II',
    'Zone III',
] as const;

function cleanPart(val?: string | null): string {
    return (val ?? '').trim().replace(/\s+/g, ' ');
}

function cleanOptional(val?: string | null): string {
    const cleaned = cleanPart(val);
    if (!cleaned || ['n/a', 'na', 'none', '-'].includes(cleaned.toLowerCase())) {
        return '';
    }
    return cleaned;
}

/**
 * Single consistent display-name formatter across the entire frontend.
 * Matches backend App\Support\ParishionerNameFormatter::format().
 */
export function formatFullName(
    firstName?: string | null,
    middleName?: string | null,
    lastName?: string | null,
    nameExtension?: string | null,
    customExtension?: string | null
): string {
    const first = cleanPart(firstName);
    const middle = cleanOptional(middleName);
    const last = cleanPart(lastName);
    const rawExt = (nameExtension ?? '').trim();
    const ext = cleanOptional(rawExt.toLowerCase() === 'other' ? customExtension : rawExt);

    return [first, middle, last, ext].filter(Boolean).join(' ');
}

export function calculateAge(dateOfBirth?: string | null): number | null {
    if (!dateOfBirth) return null;
    const dob = new Date(dateOfBirth);
    if (Number.isNaN(dob.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
    }
    return age >= 0 && age <= 130 ? age : null;
}

export function normalizePhilippinePhone(input?: string | null): string {
    const compact = (input ?? '').trim().replace(/[\s\-()]+/g, '');
    if (/^\+63(9\d{9})$/.test(compact)) {
        return '0' + compact.slice(3);
    }
    if (/^63(9\d{9})$/.test(compact)) {
        return '0' + compact.slice(2);
    }
    return compact;
}

export function isValidPhilippinePhone(input?: string | null): boolean {
    return /^09\d{9}$/.test(normalizePhilippinePhone(input));
}
