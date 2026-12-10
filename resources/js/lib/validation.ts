/**
 * Shared frontend validation and input sanitization helpers.
 * Mirrors backend Laravel validation rules for immediate, human-friendly feedback.
 */

const PERSON_NAME_REGEX = /^[\p{L}\s.'\-,]+$/u;
const FAMILY_NAME_REGEX = /^[\p{L}\s.'\-,&]+$/u;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;
const PH_MOBILE_REGEX = /^09\d{9}$/;
const PIN_4_REGEX = /^\d{4}$/;
const CODE_6_REGEX = /^\d{6}$/;

export function isNotBlank(value: string | null | undefined): boolean {
    return typeof value === 'string' && value.trim().length > 0;
}

export function sanitizeDigits(value: string, maxLength?: number): string {
    const digits = value.replace(/\D/g, '');
    return typeof maxLength === 'number' ? digits.slice(0, maxLength) : digits;
}

export function sanitizePersonName(value: string): string {
    return value.replace(/[^\p{L}\s.'\-,]/gu, '');
}

export function sanitizeFamilyName(value: string): string {
    return value.replace(/[^\p{L}\s.'\-,&]/gu, '');
}

export function isValidPersonName(value: string): boolean {
    const trimmed = value.trim();
    return trimmed.length >= 2 && trimmed.length <= 150 && PERSON_NAME_REGEX.test(trimmed);
}

export function isValidFamilyName(value: string): boolean {
    const trimmed = value.trim();
    return trimmed.length >= 2 && trimmed.length <= 150 && FAMILY_NAME_REGEX.test(trimmed);
}

export function isValidPin(value: string): boolean {
    return PIN_4_REGEX.test(value.trim());
}

export function isValidSixDigitCode(value: string): boolean {
    return CODE_6_REGEX.test(value.trim());
}

export function isValidPhPhone(value: string): boolean {
    return PH_MOBILE_REGEX.test(value.replace(/\D/g, ''));
}

export function isValidEmail(value: string): boolean {
    return EMAIL_REGEX.test(value.trim());
}

export function isValidGmail(value: string): boolean {
    return GMAIL_REGEX.test(value.trim());
}

export function isValidDob(value: string): boolean {
    if (!value) return true;
    const parsed = new Date(value + 'T00:00:00');
    if (Number.isNaN(parsed.getTime())) return false;
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const earliest = new Date('1900-01-01T00:00:00');
    return parsed >= earliest && parsed <= today;
}

export function todayIsoDate(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
