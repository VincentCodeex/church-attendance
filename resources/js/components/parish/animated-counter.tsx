import React, { useEffect, useState } from 'react';

interface AnimatedCounterProps {
    value: number;
    suffix?: string;
    duration?: number;
}

/**
 * Subtle, reduced-motion-safe number counter for real backend dashboard statistics.
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
    value,
    suffix = '',
    duration = 450,
}) => {
    const [display, setDisplay] = useState<number>(value);

    useEffect(() => {
        if (typeof window === 'undefined') {
            setDisplay(value);
            return;
        }
        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced || duration <= 0) {
            setDisplay(value);
            return;
        }

        let rafId = 0;
        const start = performance.now();
        const from = 0;

        const tick = (now: number) => {
            const elapsed = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(from + (value - from) * eased));
            if (progress < 1) {
                rafId = requestAnimationFrame(tick);
            }
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [value, duration]);

    return (
        <>
            {display}
            {suffix}
        </>
    );
};
