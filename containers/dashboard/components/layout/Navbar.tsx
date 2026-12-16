
"use client";

import { useState } from "react";

import NavbarButton from "@/components/layout/navbar/NavbarButton";
import routes from "@/public/routes.json";
import { useLanguage } from "@/contexts/LanguageContext";

import { RouteConfig } from "@/types/layout";
import NavbarLogo from "./navbar/NavbarLogo";

export default function Navbar() {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const { t } = useLanguage();
    const itens: RouteConfig[] = routes;
    const routeLabels = t.nav.routes as Record<string, string>;

    return (
        <nav className="fixed inset-x-0 top-0 z-20 px-4 pt-4">
            <div className="
                navbar-glass
                relative mx-auto grid max-w-7xl
                grid-cols-[1fr_auto] items-center
                gap-3
                rounded-2xl p-3
            ">

                {/* Logo */}
                <NavbarLogo />

                {/* Mobile menu button */}
                <button
                    type="button"
                    className="
                        flex h-10 w-10 items-center justify-center
                        rounded-xl
                        text-neutral-700
                        transition-colors
                        hover:bg-[color-mix(in_srgb,var(--accent-500)_15%,transparent)]
                        hover:text-[var(--accent-500)]
                        focus-visible:outline-none
                        focus-visible:ring-2
                        focus-visible:ring-[var(--accent-500)]
                        dark:text-neutral-200
                        md:hidden
                    "
                    aria-controls="navbar-default"
                    aria-expanded={isMenuOpen}
                    aria-label={isMenuOpen ? t.nav.closeMenu : t.nav.openMenu}
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                >
                    <svg
                        className="h-6 w-6"
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <path
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeWidth="2"
                            d="M5 7h14M5 12h14M5 17h14"
                        />
                    </svg>
                </button>

                {/* Navigation */}
                <div
                    id="navbar-default"
                    className={`
                        ${isMenuOpen ? "block" : "hidden"}
                        col-span-2 w-full
                        md:absolute md:left-1/2 md:top-1/2
                        md:col-span-1 md:w-auto
                        md:-translate-x-1/2 md:-translate-y-1/2
                        md:block
                    `}
                >
                    <ul className="
                        flex flex-col gap-1
                        rounded-xl border border-neutral-200/70
                        bg-white/25
                        backdrop-blur-2xl
                        dark:bg-white/5
                        dark:border-white/10
                        md:flex-row md:flex-nowrap md:items-center md:gap-2
                        md:border-0 md:bg-transparent md:p-0
                        md:dark:bg-transparent
                    ">
                        {itens.map((route) => (
                            <li
                                key={route.path}
                                className="md:shrink-0 md:whitespace-nowrap"
                            >
                                <NavbarButton
                                    path={route.path}
                                    onSelect={() => setIsMenuOpen(false)}
                                >
                                    {(route.id && routeLabels[route.id]) || route.name}
                                </NavbarButton>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </nav>
    );
}