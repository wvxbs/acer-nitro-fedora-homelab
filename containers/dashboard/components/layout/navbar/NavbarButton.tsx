"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import Button from "@/components/ui/Button";

interface NavbarButtonProps {
    path: string;
    onSelect?: () => void;
    children: ReactNode;
}

export default function NavbarButton({
    path,
    onSelect,
    children,
}: NavbarButtonProps) {
    const pathname = usePathname();
    const isActive = pathname === path;

    return (
        <Button
            variant="ghost"
            href={path}
            onClick={onSelect}
            className={`
                shrink-0 whitespace-nowrap rounded-xl
                px-4 py-2.5
                font-mono text-sm md:text-base
                transition-all duration-200
                ${
                    isActive
                        ? "text-[var(--accent-500)]"
                        : "text-neutral"
                }
            `}
        >
            {children}
        </Button>
    );
}
