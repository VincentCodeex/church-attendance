<?php

namespace App\Support;

use Illuminate\Support\Str;

class ParishionerNameFormatter
{
    public const STANDARD_EXTENSIONS = [
        'Jr.',
        'Sr.',
        'II',
        'III',
        'IV',
    ];

    /**
     * Format structured Filipino/international name components into a single clean display name.
     * Never inserts "N/A" and ignores "None" extensions.
     */
    public static function format(
        ?string $firstName,
        ?string $middleName = null,
        ?string $lastName = null,
        ?string $nameExtension = null
    ): string {
        $first = self::cleanPart($firstName);
        $middle = self::cleanOptionalPart($middleName);
        $last = self::cleanPart($lastName);
        $ext = self::cleanExtension($nameExtension);

        $parts = array_values(array_filter([$first, $middle, $last, $ext], fn ($p) => $p !== ''));

        return implode(' ', $parts);
    }

    public static function cleanPart(?string $value): string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return '';
        }

        return (string) preg_replace('/\s+/', ' ', $trimmed);
    }

    public static function cleanOptionalPart(?string $value): string
    {
        $cleaned = self::cleanPart($value);
        if ($cleaned === '' || in_array(strtolower($cleaned), ['n/a', 'na', 'none', '-'], true)) {
            return '';
        }

        return $cleaned;
    }

    public static function cleanExtension(?string $value): string
    {
        $cleaned = self::cleanOptionalPart($value);
        if ($cleaned === '' || strtolower($cleaned) === 'other') {
            return '';
        }

        return $cleaned;
    }

    /**
     * Validate legitimate human name characters (letters, spaces, hyphens, apostrophes, periods, ñ/Ñ, accented letters).
     */
    public static function isValidNamePart(string $value): bool
    {
        $trimmed = self::cleanPart($value);
        if ($trimmed === '') {
            return false;
        }

        return (bool) preg_match("/^[\p{L}\s'\.\-]+$/u", $trimmed);
    }

    /**
     * Normalize Philippine mobile numbers supporting 09XXXXXXXXX, +639XXXXXXXXX, 639XXXXXXXXX.
     * Returns normalized 09XXXXXXXXX if valid, or trimmed original value otherwise.
     */
    public static function normalizePhilippinePhone(?string $phone): ?string
    {
        $raw = trim((string) $phone);
        if ($raw === '') {
            return null;
        }

        $compact = (string) preg_replace('/[\s\-\(\)]+/', '', $raw);

        if (preg_match('/^\+63(9\d{9})$/', $compact, $m)) {
            return '0'.$m[1];
        }

        if (preg_match('/^63(9\d{9})$/', $compact, $m)) {
            return '0'.$m[1];
        }

        if (preg_match('/^(09\d{9})$/', $compact, $m)) {
            return $m[1];
        }

        return $compact;
    }

    public static function isValidPhilippinePhone(?string $phone): bool
    {
        $normalized = self::normalizePhilippinePhone($phone);

        return $normalized !== null && (bool) preg_match('/^09\d{9}$/', $normalized);
    }

    /**
     * Combine structured residential address fields into a single readable address string.
     */
    public static function formatAddress(array $fields): ?string
    {
        $parts = array_values(array_filter([
            self::cleanOptionalPart($fields['house_number'] ?? null),
            self::cleanOptionalPart($fields['street'] ?? null),
            self::cleanOptionalPart($fields['purok_subdivision'] ?? null),
            self::cleanOptionalPart($fields['barangay'] ?? null),
            self::cleanOptionalPart($fields['municipality_city'] ?? null),
            self::cleanOptionalPart($fields['province'] ?? null),
            self::cleanOptionalPart($fields['region'] ?? null),
            self::cleanOptionalPart($fields['zip_code'] ?? null),
        ], fn ($p) => $p !== ''));

        if (empty($parts)) {
            $fallback = self::cleanPart($fields['address'] ?? null);

            return $fallback !== '' ? $fallback : null;
        }

        return implode(', ', $parts);
    }

    /**
     * Safely attempt to split an existing legacy full name into structured fields ONLY when reliable.
     * Never guesses middle names on ambiguous multi-word names.
     *
     * @return array{first_name: ?string, middle_name: ?string, last_name: ?string, name_extension: ?string}
     */
    public static function safeSplitLegacyName(?string $fullName): array
    {
        $cleaned = self::cleanPart($fullName);
        if ($cleaned === '') {
            return [
                'first_name' => null,
                'middle_name' => null,
                'last_name' => null,
                'name_extension' => null,
            ];
        }

        $tokens = explode(' ', $cleaned);
        $extension = null;

        // Detect trailing standard suffix safely
        if (count($tokens) >= 3) {
            $lastToken = end($tokens);
            $normalizedSuffix = rtrim($lastToken, '.');
            foreach (self::STANDARD_EXTENSIONS as $std) {
                if (strcasecmp($normalizedSuffix, rtrim($std, '.')) === 0) {
                    $extension = $std;
                    array_pop($tokens);
                    break;
                }
            }
        }

        // Only split cleanly when 2 tokens (First Last) or 3 tokens with middle initial (e.g. "Vincent P. Dela" is ambiguous, only "First X. Last")
        if (count($tokens) === 2) {
            return [
                'first_name' => $tokens[0],
                'middle_name' => null,
                'last_name' => $tokens[1],
                'name_extension' => $extension,
            ];
        }

        if (count($tokens) === 3 && preg_match('/^[A-Za-z]\.?$/', $tokens[1])) {
            return [
                'first_name' => $tokens[0],
                'middle_name' => $tokens[1],
                'last_name' => $tokens[2],
                'name_extension' => $extension,
            ];
        }

        // Ambiguous multi-word Filipino surname/first name (e.g., "Dela Cruz"): do not guess
        return [
            'first_name' => null,
            'middle_name' => null,
            'last_name' => null,
            'name_extension' => $extension,
        ];
    }

    /**
     * Generate a secure, opaque, non-PII QR identifier for attendance check-in.
     */
    public static function generateQrToken(): string
    {
        return 'FATQR-'.strtoupper(Str::random(16));
    }
}
