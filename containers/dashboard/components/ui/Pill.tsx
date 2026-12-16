import type { PillProps, PillVariant } from "@/types/layout";

const variants: Record<PillVariant, string> = {
    default: "text-neutral-800 dark:text-zinc-100",
    accent: "text-[var(--accent-700)] dark:text-[var(--accent-500)]",
    success: "text-emerald-700 dark:text-emerald-400",
    warning: "text-amber-700 dark:text-amber-400",
    danger: "text-red-700 dark:text-red-400",
    neutral: "text-neutral-600 dark:text-zinc-300",
};

export default function Pill({
    children,
    variant = "default",
    className = "",
}: PillProps) {
    const resolvedVariant: PillVariant =
        typeof variant === "string" && variant in variants
            ? (variant as PillVariant)
            : "default";

    return (
        <span
            className={`
                pill inline-flex w-fit items-center
                rounded-full px-3 py-1
                text-sm font-medium
                ${variants[resolvedVariant]}
                ${className}
            `}
        >
            {children}
        </span>
    );
}