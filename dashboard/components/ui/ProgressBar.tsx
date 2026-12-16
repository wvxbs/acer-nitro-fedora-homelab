"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import type { ProgressBarProps } from "@/types/layout";

export default function ProgressBar({
    value,
    max = 100,
    className = "",
    trackClassName = "",
    indicatorClassName = "",
    label,
    suffix,
}: ProgressBarProps) {
    const { t } = useLanguage();
    const resolvedLabel = label ?? t.common.usage;

    const percentage =
        value != null &&
        Number.isFinite(value) &&
        Number.isFinite(max) &&
        max > 0
            ? Math.min(100, Math.max(0, (value / max) * 100))
            : 0;

    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <div
                role="progressbar"
                aria-label={resolvedLabel}
                aria-valuenow={percentage}
                aria-valuemin={0}
                aria-valuemax={100}
                className={`
                    glass-progress-track
                    h-2 min-w-0 flex-1 overflow-hidden rounded-full
                    ${trackClassName}
                `}
            >
                <div
                    className={`
                        glass-progress-indicator
                        h-full rounded-full
                        transition-[width] duration-500
                        ${indicatorClassName}
                    `}
                    style={{ width: `${percentage}%` }}
                />
            </div>

            {suffix != null && (
                <span className="
                    shrink-0 text-xs font-normal tabular-nums
                    text-neutral-600 dark:text-zinc-400
                ">
                    {suffix}
                </span>
            )}
        </div>
    );
}
