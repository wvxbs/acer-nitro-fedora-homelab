
import { ButtonProps } from "@/types/layout";
import Link from "next/link";

export default function Button({
    children,
    href,
    onClick,
    className = "",
    type = "button",
    disabled = false,
    style,
    ariaLabel,
    ariaPressed,
}: ButtonProps) {
    const styles = `
        glass-button
        inline-flex items-center justify-center
        rounded-xl px-3 py-2 text-sm font-medium
        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-[var(--accent-500)]
        focus-visible:ring-offset-2
        dark:focus-visible:ring-offset-zinc-950
        ${className}
    `;

    if (href) {
        return (
            <Link
                href={href}
                className={styles}
                onClick={onClick}
                style={style}
                aria-label={ariaLabel}
                aria-pressed={ariaPressed}
                aria-disabled={disabled}
                tabIndex={disabled ? -1 : undefined}
            >
                {children}
            </Link>
        );
    }

    return (
        <button
            type={type}
            onClick={onClick}
            className={styles}
            disabled={disabled}
            style={style}
            aria-label={ariaLabel}
            aria-pressed={ariaPressed}
        >
            {children}
        </button>
    );
}