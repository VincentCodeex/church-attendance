import React from 'react';
import { LiturgicalSeason } from '@/types/parish';
import { getLiturgicalTheme } from '@/lib/parish-theme';

// =============================================================================
// LITURGICAL SEASON SVG ARTWORK & ICONS
// =============================================================================

/**
 * Bethlehem Radiant Star (Christmas)
 */
export const BethlehemStarSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="1" />
                <stop offset="40%" stopColor="#f59e0b" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#b45309" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="starGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fffbeb" />
                <stop offset="45%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45" fill="url(#starGlow)" />
        {/* Main 4 long points */}
        <polygon points="50,2 54,42 98,50 54,58 50,98 46,58 2,50 46,42" fill="url(#starGold)" filter="drop-shadow(0 0 6px rgba(251, 191, 36, 0.8))" />
        {/* Diagonal 4 smaller points */}
        <polygon points="50,18 56,44 82,50 56,56 50,82 44,56 18,50 44,44" fill="#fef3c7" opacity="0.9" />
        {/* Center radiance diamond */}
        <circle cx="50" cy="50" r="5" fill="#ffffff" />
    </svg>
);

/**
 * Christmas Holly, Bells & Pine Garland (Christmas Header / Corners)
 */
export const ChristmasGarlandSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
    <svg viewBox="0 0 320 60" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="hollyGreen" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#15803d" />
                <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
            <radialGradient id="berryRed" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#f87171" />
                <stop offset="50%" stopColor="#dc2626" />
                <stop offset="100%" stopColor="#7f1d1d" />
            </radialGradient>
            <linearGradient id="goldBell" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="60%" stopColor="#eab308" />
                <stop offset="100%" stopColor="#a16207" />
            </linearGradient>
        </defs>
        {/* Pine needles / garland base */}
        <path d="M10 20 Q 80 45, 160 30 Q 240 45, 310 20" stroke="#064e3b" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
        <path d="M20 22 Q 85 48, 160 33 Q 235 48, 300 22" stroke="#166534" strokeWidth="3" strokeLinecap="round" />
        {/* Holly Leaf 1 */}
        <path d="M70 25 C 65 15, 80 10, 85 18 C 95 10, 105 20, 95 28 C 105 35, 90 45, 80 35 C 70 42, 65 30, 70 25 Z" fill="url(#hollyGreen)" />
        {/* Holly Leaf 2 */}
        <path d="M225 25 C 220 15, 235 10, 240 18 C 250 10, 260 20, 250 28 C 260 35, 245 45, 235 35 C 225 42, 220 30, 225 25 Z" fill="url(#hollyGreen)" />
        {/* Left Berries */}
        <circle cx="82" cy="24" r="4.5" fill="url(#berryRed)" />
        <circle cx="88" cy="22" r="4" fill="url(#berryRed)" />
        <circle cx="85" cy="28" r="4" fill="url(#berryRed)" />
        {/* Right Berries */}
        <circle cx="237" cy="24" r="4.5" fill="url(#berryRed)" />
        <circle cx="243" cy="22" r="4" fill="url(#berryRed)" />
        <circle cx="240" cy="28" r="4" fill="url(#berryRed)" />
        {/* Center Golden Bells */}
        <g transform="translate(148, 12)">
            {/* Bell 1 */}
            <path d="M8 8 C 8 2, 18 2, 18 8 L 21 20 C 23 23, 3 23, 5 20 Z" fill="url(#goldBell)" />
            <circle cx="13" cy="21" r="2.5" fill="#78350f" />
            {/* Bell 2 */}
            <path d="M16 8 C 16 2, 26 2, 26 8 L 29 20 C 31 23, 11 23, 13 20 Z" fill="url(#goldBell)" opacity="0.9" />
            <circle cx="21" cy="21" r="2.5" fill="#78350f" />
            {/* Red Bow */}
            <path d="M12 7 C 6 2, 3 10, 11 8 C 16 6, 18 6, 23 8 C 31 10, 28 2, 22 7 Z" fill="#dc2626" />
            <circle cx="17" cy="7" r="2.5" fill="#b91c1c" />
            <path d="M15 8 L 12 18 M 19 8 L 22 18" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" />
        </g>
    </svg>
);

/**
 * Palm Frond (Holy Week)
 */
export const PalmFrondSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="palmGreen" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4ade80" />
                <stop offset="50%" stopColor="#15803d" />
                <stop offset="100%" stopColor="#14532d" />
            </linearGradient>
        </defs>
        {/* Central stem curving gracefully */}
        <path d="M15 85 Q 50 50, 85 15" stroke="#14532d" strokeWidth="3" strokeLinecap="round" />
        {/* Palm leaves branching out */}
        <path d="M30 70 Q 20 55, 10 60 Q 25 65, 30 70" fill="url(#palmGreen)" />
        <path d="M40 60 Q 30 40, 18 45 Q 35 53, 40 60" fill="url(#palmGreen)" />
        <path d="M50 50 Q 40 28, 28 32 Q 44 42, 50 50" fill="url(#palmGreen)" />
        <path d="M60 40 Q 52 18, 40 22 Q 54 32, 60 40" fill="url(#palmGreen)" />
        <path d="M70 30 Q 65 10, 55 14 Q 65 24, 70 30" fill="url(#palmGreen)" />
        <path d="M80 20 Q 78 5, 70 8 Q 76 16, 80 20" fill="url(#palmGreen)" />

        <path d="M35 75 Q 45 65, 55 75 Q 45 72, 35 75" fill="url(#palmGreen)" />
        <path d="M45 65 Q 60 55, 72 65 Q 58 60, 45 65" fill="url(#palmGreen)" />
        <path d="M55 55 Q 72 42, 85 52 Q 70 48, 55 55" fill="url(#palmGreen)" />
        <path d="M65 45 Q 82 30, 92 40 Q 78 37, 65 45" fill="url(#palmGreen)" />
        <path d="M75 35 Q 88 20, 95 28 Q 84 27, 75 35" fill="url(#palmGreen)" />
    </svg>
);

/**
 * Crown of Thorns & Holy Cross (Holy Week & Lent)
 */
export const CrownOfThornsCrossSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="woodCross" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#78350f" />
                <stop offset="100%" stopColor="#451a03" />
            </linearGradient>
            <linearGradient id="thornColor" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#991b1b" />
                <stop offset="100%" stopColor="#581c87" />
            </linearGradient>
        </defs>
        {/* Sacred Cross */}
        <rect x="45" y="8" width="10" height="84" rx="2" fill="url(#woodCross)" />
        <rect x="22" y="28" width="56" height="10" rx="2" fill="url(#woodCross)" />
        {/* Radiant nimbus glow behind cross intersection */}
        <circle cx="50" cy="33" r="18" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
        {/* Crown of thorns ring */}
        <ellipse cx="50" cy="33" rx="14" ry="11" stroke="url(#thornColor)" strokeWidth="3.5" fill="none" />
        {/* Barbed thorns */}
        <path d="M38 27 L 34 23 M 44 23 L 43 18 M 56 23 L 57 18 M 62 27 L 66 23" stroke="#b91c1c" strokeWidth="2" strokeLinecap="round" />
        <path d="M37 38 L 33 42 M 45 43 L 44 47 M 55 43 L 56 47 M 63 38 L 67 42" stroke="#b91c1c" strokeWidth="2" strokeLinecap="round" />
    </svg>
);

/**
 * Blooming Easter Lily (Easter)
 */
export const EasterLilySvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="lilyPetal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="80%" stopColor="#f8fafc" />
                <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <linearGradient id="lilyGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#eab308" />
            </linearGradient>
        </defs>
        {/* Background glow */}
        <circle cx="50" cy="50" r="38" fill="#fef9c3" opacity="0.4" />
        {/* Top Petal */}
        <path d="M50 50 C 42 35, 40 15, 50 8 C 60 15, 58 35, 50 50 Z" fill="url(#lilyPetal)" stroke="#cbd5e1" strokeWidth="1" />
        {/* Left Petal */}
        <path d="M50 50 C 35 42, 15 40, 8 50 C 15 60, 35 58, 50 50 Z" fill="url(#lilyPetal)" stroke="#cbd5e1" strokeWidth="1" />
        {/* Right Petal */}
        <path d="M50 50 C 65 42, 85 40, 92 50 C 85 60, 65 58, 50 50 Z" fill="url(#lilyPetal)" stroke="#cbd5e1" strokeWidth="1" />
        {/* Bottom Left Petal */}
        <path d="M50 50 C 38 58, 25 78, 30 88 C 42 85, 48 68, 50 50 Z" fill="url(#lilyPetal)" stroke="#cbd5e1" strokeWidth="1" />
        {/* Bottom Right Petal */}
        <path d="M50 50 C 62 58, 75 78, 70 88 C 58 85, 52 68, 50 50 Z" fill="url(#lilyPetal)" stroke="#cbd5e1" strokeWidth="1" />
        {/* Golden pistils / stamens */}
        <path d="M50 50 Q 46 36, 44 26 M 50 50 Q 50 34, 50 24 M 50 50 Q 54 36, 56 26" stroke="#ca8a04" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="44" cy="25" r="2.5" fill="url(#lilyGold)" />
        <circle cx="50" cy="23" r="2.5" fill="url(#lilyGold)" />
        <circle cx="56" cy="25" r="2.5" fill="url(#lilyGold)" />
    </svg>
);

/**
 * Paschal Candle & Rays (Easter)
 */
export const PaschalCandleSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="candleWax" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="50%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
            <linearGradient id="candleFlame" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#dc2626" />
                <stop offset="40%" stopColor="#f59e0b" />
                <stop offset="80%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
        </defs>
        {/* Radiant sunburst rays */}
        <circle cx="50" cy="22" r="20" fill="#fef08a" opacity="0.35" />
        {/* Candle body */}
        <rect x="42" y="38" width="16" height="56" rx="2" fill="url(#candleWax)" stroke="#d97706" strokeWidth="1.5" />
        {/* Golden base ring */}
        <ellipse cx="50" cy="94" rx="14" ry="4" fill="#b45309" />
        {/* Red Paschal Cross on Candle */}
        <path d="M47 50 L 53 50 M 50 47 L 50 62" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="square" />
        {/* Alpha and Omega */}
        <text x="47" y="46" fill="#b45309" fontSize="6" fontWeight="bold" fontFamily="serif">A</text>
        <text x="46" y="70" fill="#b45309" fontSize="6" fontWeight="bold" fontFamily="serif">Ω</text>
        {/* Wick */}
        <line x1="50" y1="38" x2="50" y2="33" stroke="#451a03" strokeWidth="2" strokeLinecap="round" />
        {/* Glowing Holy Flame */}
        <path d="M50 14 C 44 24, 46 32, 50 33 C 54 32, 56 24, 50 14 Z" fill="url(#candleFlame)" filter="drop-shadow(0 0 5px rgba(245, 158, 11, 0.9))" />
    </svg>
);

/**
 * Descending Dove of the Holy Spirit & Sacred Fire (Pentecost)
 */
export const PentecostDoveSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <radialGradient id="fireGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="40%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#b91c1c" stopOpacity="0" />
            </radialGradient>
        </defs>
        {/* Divine radiant circle */}
        <circle cx="50" cy="45" r="42" fill="url(#fireGlow)" opacity="0.75" />
        {/* 7 Divine Rays */}
        <g stroke="#fef08a" strokeWidth="1.5" opacity="0.8">
            <line x1="50" y1="45" x2="50" y2="92" />
            <line x1="50" y1="45" x2="25" y2="85" />
            <line x1="50" y1="45" x2="75" y2="85" />
            <line x1="50" y1="45" x2="10" y2="65" />
            <line x1="50" y1="45" x2="90" y2="65" />
            <line x1="50" y1="45" x2="18" y2="30" />
            <line x1="50" y1="45" x2="82" y2="30" />
        </g>
        {/* Holy Spirit Dove Descending */}
        <g fill="#ffffff" stroke="#e2e8f0" strokeWidth="1">
            {/* Body */}
            <ellipse cx="50" cy="50" rx="9" ry="16" transform="rotate(180 50 50)" />
            {/* Head descending */}
            <circle cx="50" cy="67" r="6" />
            {/* Beak */}
            <polygon points="48,72 52,72 50,77" fill="#f59e0b" />
            {/* Left Wing */}
            <path d="M43 45 C 32 30, 16 32, 10 40 C 22 46, 32 50, 42 53 Z" />
            {/* Right Wing */}
            <path d="M57 45 C 68 30, 84 32, 90 40 C 78 46, 68 50, 58 53 Z" />
            {/* Tail feathers */}
            <path d="M46 35 L 42 18 L 48 24 L 50 16 L 52 24 L 58 18 L 54 35 Z" />
        </g>
        {/* Golden Halo */}
        <circle cx="50" cy="67" r="8" stroke="#f59e0b" strokeWidth="1.5" fill="none" />
    </svg>
);

/**
 * Sacred Chi-Rho & Wheat Sheaf (Ordinary Time)
 */
export const ChiRhoWheatSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="chiRhoGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#ca8a04" />
                <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
            <linearGradient id="wheatGreen" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#86efac" />
                <stop offset="100%" stopColor="#15803d" />
            </linearGradient>
        </defs>
        {/* Laurel / olive wreath surrounding symbol */}
        <path d="M22 68 C 12 50, 18 28, 35 18 M 78 68 C 88 50, 82 28, 65 18" stroke="url(#wheatGreen)" strokeWidth="3" strokeLinecap="round" />
        {/* Laurel leaves */}
        <circle cx="16" cy="50" r="3.5" fill="#16a34a" />
        <circle cx="20" cy="36" r="3.5" fill="#16a34a" />
        <circle cx="28" cy="24" r="3.5" fill="#16a34a" />
        <circle cx="84" cy="50" r="3.5" fill="#16a34a" />
        <circle cx="80" cy="36" r="3.5" fill="#16a34a" />
        <circle cx="72" cy="24" r="3.5" fill="#16a34a" />
        {/* Chi (X) */}
        <line x1="32" y1="68" x2="68" y2="32" stroke="url(#chiRhoGold)" strokeWidth="5" strokeLinecap="round" />
        <line x1="32" y1="32" x2="68" y2="68" stroke="url(#chiRhoGold)" strokeWidth="5" strokeLinecap="round" />
        {/* Rho (P) */}
        <line x1="50" y1="20" x2="50" y2="82" stroke="url(#chiRhoGold)" strokeWidth="6" strokeLinecap="round" />
        <path d="M50 20 C 66 20, 68 40, 50 40" stroke="url(#chiRhoGold)" strokeWidth="5" strokeLinecap="round" fill="none" />
        {/* Alpha & Omega */}
        <text x="24" y="55" fill="#eab308" fontSize="10" fontWeight="bold" fontFamily="serif">A</text>
        <text x="68" y="55" fill="#eab308" fontSize="10" fontWeight="bold" fontFamily="serif">Ω</text>
    </svg>
);

/**
 * Advent Wreath with 4 Candles (Advent)
 */
export const AdventWreathSvg: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <defs>
            <linearGradient id="wreathPine" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#15803d" />
                <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
            <linearGradient id="violetCandle" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9333ea" />
                <stop offset="100%" stopColor="#581c87" />
            </linearGradient>
            <linearGradient id="roseCandle" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f472b6" />
                <stop offset="100%" stopColor="#db2777" />
            </linearGradient>
        </defs>
        {/* Evergreen circular wreath */}
        <ellipse cx="50" cy="70" rx="38" ry="16" fill="none" stroke="url(#wreathPine)" strokeWidth="12" />
        {/* Candle 1 (Purple - Prophecy / Hope) */}
        <rect x="22" y="38" width="7" height="32" rx="1.5" fill="url(#violetCandle)" />
        <ellipse cx="25.5" cy="30" rx="3" ry="5" fill="#facc15" filter="drop-shadow(0 0 4px #eab308)" />
        {/* Candle 2 (Purple - Bethlehem / Peace) */}
        <rect x="39" y="30" width="7" height="40" rx="1.5" fill="url(#violetCandle)" />
        <ellipse cx="42.5" cy="22" rx="3" ry="5" fill="#facc15" filter="drop-shadow(0 0 4px #eab308)" />
        {/* Candle 3 (Rose - Shepherd / Joy - Gaudete) */}
        <rect x="55" y="30" width="7" height="40" rx="1.5" fill="url(#roseCandle)" />
        <ellipse cx="58.5" cy="22" rx="3" ry="5" fill="#f472b6" filter="drop-shadow(0 0 4px #f43f5e)" />
        {/* Candle 4 (Purple - Angels / Love) */}
        <rect x="71" y="38" width="7" height="32" rx="1.5" fill="url(#violetCandle)" />
        <ellipse cx="74.5" cy="30" rx="3" ry="5" fill="#facc15" filter="drop-shadow(0 0 4px #eab308)" />
    </svg>
);

// =============================================================================
// COMPONENT 1: LITURGICAL ATMOSPHERE (Ambient seasonal effects across screen)
// =============================================================================

export const LiturgicalAtmosphere: React.FC<{ season?: LiturgicalSeason }> = ({ season = 'Ordinary Time' }) => {
    if (season === 'Christmas') {
        return (
            <div className="pointer-events-none fixed inset-0 overflow-hidden z-10 select-none opacity-60">
                {/* Floating Gentle Bethlehem Stars & Snow Particles */}
                <div className="absolute top-3 left-[8%] animate-pulse">
                    <BethlehemStarSvg size={24} className="opacity-80" />
                </div>
                <div className="absolute top-12 left-[25%] animate-bounce duration-1000">
                    <span className="text-amber-300 text-sm">✦</span>
                </div>
                <div className="absolute top-6 right-[15%] animate-pulse">
                    <BethlehemStarSvg size={28} className="opacity-90" />
                </div>
                <div className="absolute top-16 right-[32%] animate-pulse">
                    <span className="text-yellow-200 text-xs">✨</span>
                </div>
                <div className="absolute bottom-10 left-[12%] animate-pulse">
                    <span className="text-amber-200/50 text-base">⭐</span>
                </div>
                <div className="absolute bottom-20 right-[10%] animate-pulse">
                    <span className="text-amber-100/40 text-lg">❄</span>
                </div>
            </div>
        );
    }

    if (season === 'Holy Week') {
        return (
            <div className="pointer-events-none fixed inset-0 overflow-hidden z-10 select-none opacity-40">
                {/* Solemn Palm frond & reverent light accents */}
                <div className="absolute top-2 left-[5%] rotate-12">
                    <PalmFrondSvg size={44} className="opacity-40" />
                </div>
                <div className="absolute top-3 right-[8%] -rotate-12">
                    <PalmFrondSvg size={48} className="opacity-40" />
                </div>
                <div className="absolute bottom-6 left-[18%] opacity-30">
                    <CrownOfThornsCrossSvg size={40} />
                </div>
            </div>
        );
    }

    if (season === 'Easter') {
        return (
            <div className="pointer-events-none fixed inset-0 overflow-hidden z-10 select-none opacity-50">
                {/* Resplendent Golden Rays & Easter Lilies */}
                <div className="absolute top-2 left-[12%] animate-pulse">
                    <span className="text-amber-400 text-lg">✨</span>
                </div>
                <div className="absolute top-4 right-[16%] animate-pulse">
                    <EasterLilySvg size={36} className="opacity-60" />
                </div>
                <div className="absolute top-10 left-[4%]">
                    <EasterLilySvg size={32} className="opacity-50" />
                </div>
            </div>
        );
    }

    if (season === 'Pentecost') {
        return (
            <div className="pointer-events-none fixed inset-0 overflow-hidden z-10 select-none opacity-40">
                <div className="absolute top-3 left-[15%] animate-pulse">
                    <span className="text-red-500 text-base">🔥</span>
                </div>
                <div className="absolute top-2 right-[20%] animate-pulse">
                    <span className="text-orange-400 text-sm">🔥</span>
                </div>
            </div>
        );
    }

    return null;
};

// =============================================================================
// COMPONENT 2: LITURGICAL HEADER DECORATIONS (Mounted inside main headers)
// =============================================================================

export const LiturgicalHeaderDecorations: React.FC<{
    season?: LiturgicalSeason;
    className?: string;
}> = ({ season = 'Ordinary Time', className = '' }) => {
    switch (season) {
        case 'Christmas':
            return (
                <div className={`relative flex items-center gap-2 overflow-hidden ${className}`}>
                    {/* Left Bethlehem Star */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <BethlehemStarSvg size={26} className="animate-pulse" />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-amber-300 uppercase font-serif">
                            Nativity of the Lord
                        </span>
                    </div>

                    {/* Center Christmas Holly & Bells Garland */}
                    <div className="hidden xl:block max-w-[180px] opacity-90">
                        <ChristmasGarlandSvg className="w-full h-8" />
                    </div>

                    {/* Right Nativity Badge with Golden Bell */}
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-[11px] font-bold text-amber-200">
                        <span>⭐</span>
                        <span className="font-serif">Gloria in Excelsis Deo</span>
                    </div>
                </div>
            );

        case 'Holy Week':
            return (
                <div className={`relative flex items-center gap-2 ${className}`}>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <PalmFrondSvg size={26} />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-rose-300 uppercase font-serif">
                            The Paschal Triduum
                        </span>
                    </div>
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-950/60 border border-red-500/40 text-[11px] font-bold text-rose-200">
                        <CrownOfThornsCrossSvg size={16} />
                        <span className="font-serif">Passio Domini Nostri</span>
                    </div>
                </div>
            );

        case 'Lent':
            return (
                <div className={`relative flex items-center gap-2 ${className}`}>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <CrownOfThornsCrossSvg size={24} />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-purple-300 uppercase font-serif">
                            Lenten Fast &amp; Prayer
                        </span>
                    </div>
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-950/50 border border-purple-500/30 text-[11px] font-bold text-purple-200 font-serif">
                        <span>⏳</span>
                        <span>40 Days of Desert Renewal</span>
                    </div>
                </div>
            );

        case 'Easter':
            return (
                <div className={`relative flex items-center gap-2 ${className}`}>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <EasterLilySvg size={24} />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-amber-300 uppercase font-serif">
                            The Resurrection of the Lord
                        </span>
                    </div>
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-[11px] font-bold text-amber-200 font-serif">
                        <PaschalCandleSvg size={16} />
                        <span>Surrexit Christus, Alleluia!</span>
                    </div>
                </div>
            );

        case 'Pentecost':
            return (
                <div className={`relative flex items-center gap-2 ${className}`}>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <PentecostDoveSvg size={24} />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-red-300 uppercase font-serif">
                            Solemnity of Pentecost
                        </span>
                    </div>
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-900/50 border border-red-400/40 text-[11px] font-bold text-red-200 font-serif">
                        <span>🔥</span>
                        <span>Veni Sancte Spiritus</span>
                    </div>
                </div>
            );

        case 'Advent':
            return (
                <div className={`relative flex items-center gap-2 ${className}`}>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <AdventWreathSvg size={24} />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-purple-300 uppercase font-serif">
                            Season of Advent
                        </span>
                    </div>
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-900/50 border border-purple-400/30 text-[11px] font-bold text-purple-200 font-serif">
                        <span>🕯️</span>
                        <span>Veni, Veni, Emmanuel</span>
                    </div>
                </div>
            );

        case 'Ordinary Time':
        default:
            return (
                <div className={`relative flex items-center gap-2 ${className}`}>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <ChiRhoWheatSvg size={24} />
                        <span className="hidden md:inline-block text-[10px] font-black tracking-widest text-emerald-300 uppercase font-serif">
                            Tempus per Annum
                        </span>
                    </div>
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-[11px] font-bold text-emerald-200 font-serif">
                        <span>🌿</span>
                        <span>Walk in the Light of Christ</span>
                    </div>
                </div>
            );
    }
};

// =============================================================================
// COMPONENT 3: LITURGICAL SEASON BANNER (Featured Hero Card for Command Center)
// =============================================================================

export const LiturgicalSeasonBanner: React.FC<{
    season?: LiturgicalSeason;
    onOpenSeasonModal?: () => void;
}> = ({ season = 'Ordinary Time', onOpenSeasonModal }) => {
    const theme = getLiturgicalTheme(season);

    return (
        <div
            className={`relative overflow-hidden rounded-2xl p-4 sm:p-5 text-white shadow-md border ${
                season === 'Christmas'
                    ? 'bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#172554] border-amber-400/50'
                    : season === 'Holy Week'
                    ? 'bg-gradient-to-r from-[#450a0a] via-[#7f1d1d] to-[#581c87] border-red-500/40'
                    : season === 'Lent'
                    ? 'bg-gradient-to-r from-[#2e1065] via-[#4a044e] to-[#3b0764] border-fuchsia-500/40'
                    : season === 'Easter'
                    ? 'bg-gradient-to-r from-[#1e293b] via-[#334155] to-[#78350f] border-amber-300/60'
                    : season === 'Pentecost'
                    ? 'bg-gradient-to-r from-[#7f1d1d] via-[#991b1b] to-[#c2410c] border-red-500/50'
                    : season === 'Advent'
                    ? 'bg-gradient-to-r from-[#1e1b4b] via-[#2e1065] to-[#3b0764] border-purple-500/40'
                    : 'bg-gradient-to-r from-[#042f2e] via-[#064e3b] to-[#14532d] border-emerald-500/40'
            }`}
        >
            {/* Top seasonal corner decorations */}
            <div className="absolute top-0 right-0 p-3 opacity-20 pointer-events-none">
                {season === 'Christmas' && <BethlehemStarSvg size={100} />}
                {season === 'Holy Week' && <CrownOfThornsCrossSvg size={100} />}
                {season === 'Lent' && <CrownOfThornsCrossSvg size={90} />}
                {season === 'Easter' && <EasterLilySvg size={100} />}
                {season === 'Pentecost' && <PentecostDoveSvg size={100} />}
                {season === 'Advent' && <AdventWreathSvg size={100} />}
                {season === 'Ordinary Time' && <ChiRhoWheatSvg size={100} />}
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    {/* Season Emblem Art */}
                    <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-xs border border-white/20 shadow-inner">
                        {season === 'Christmas' && <BethlehemStarSvg size={38} className="animate-pulse" />}
                        {season === 'Holy Week' && <PalmFrondSvg size={36} />}
                        {season === 'Lent' && <CrownOfThornsCrossSvg size={34} />}
                        {season === 'Easter' && <EasterLilySvg size={36} />}
                        {season === 'Pentecost' && <PentecostDoveSvg size={36} />}
                        {season === 'Advent' && <AdventWreathSvg size={36} />}
                        {season === 'Ordinary Time' && <ChiRhoWheatSvg size={36} />}
                    </div>

                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-md bg-white/15 text-white/90 border border-white/10">
                                Active Liturgical Season &bull; {theme.colorName}
                            </span>
                            {season === 'Christmas' && (
                                <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                                    <span>⭐</span> Nativity Season
                                </span>
                            )}
                            {season === 'Holy Week' && (
                                <span className="text-[11px] font-bold text-rose-300 flex items-center gap-1">
                                    <span>🌿</span> Paschal Triduum
                                </span>
                            )}
                        </div>

                        <h3 className="text-xl sm:text-2xl font-black font-serif tracking-tight mt-1">
                            {theme.name}
                        </h3>
                        <p className="text-xs text-white/80 font-serif italic mt-0.5 max-w-xl">
                            &ldquo;{theme.scriptureMotto}&rdquo;
                        </p>
                    </div>
                </div>

                {onOpenSeasonModal && (
                    <button
                        type="button"
                        onClick={onOpenSeasonModal}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-bold text-white transition-all shadow-xs shrink-0 cursor-pointer"
                    >
                        <span>Change Season Theme</span>
                        <span className="text-amber-300">&rarr;</span>
                    </button>
                )}
            </div>
        </div>
    );
};
