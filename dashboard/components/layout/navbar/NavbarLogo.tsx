"use client";

import Link from "next/link";

import { useLanguage } from "@/contexts/LanguageContext";

export default function NavbarLogo() {
    const { t } = useLanguage();

    return (
        <Link
            href="/"
            aria-label={t.nav.logoAriaLabel}
            className="flex items-center justify-self-start"
        >
            <span
                aria-hidden="true"
                className="h-10 w-24 bg-[var(--accent-500)]"
                style={{
                    maskImage: 'url("/Nitro%20Homelab.png")',
                    WebkitMaskImage: 'url("/Nitro%20Homelab.png")',
                    maskRepeat: "no-repeat",
                    WebkitMaskRepeat: "no-repeat",
                    maskPosition: "center",
                    WebkitMaskPosition: "center",
                    maskSize: "contain",
                    WebkitMaskSize: "contain",
                }}
            />
        </Link>
    );
}
