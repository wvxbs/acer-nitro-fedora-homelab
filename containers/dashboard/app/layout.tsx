
import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

import Navbar from "@/components/layout/Navbar";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { DashboardCardsProvider } from "@/contexts/CardsContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { DashboardConfigProvider } from "@/contexts/DashboardConfigContext";
import type { ContainerProps } from "@/types/layout";

export const metadata: Metadata = {
    title: "Homelab",
    description: "Painel dos serviços do homelab.",
    icons: {
        icon: "/icon.png",
    },
};

export default function RootLayout({
    children,
}: ContainerProps) {
    return (
        <html lang="pt-BR" suppressHydrationWarning className="h-full w-full">
            <head>
                <Script id="random-glass-light" strategy="beforeInteractive">
                    {`
                        (() => {
                            const margin = 8;
                            const corners = [
                                [margin, margin],
                                [100 - margin, margin],
                                [margin, 100 - margin],
                                [100 - margin, 100 - margin],
                            ];

                            const [x, y] = corners[
                                Math.floor(Math.random() * corners.length)
                            ];

                            document.documentElement.style.setProperty(
                                "--top",
                                x + "% " + y + "%"
                            );
                        })();
                    `}
                </Script>
            </head>

            <body className="
                min-h-full w-full
                antialiased font-sans
                select-none
                bg-white text-black
                dark:bg-black dark:text-white
            ">
                <LanguageProvider>
                    <ThemeProvider>
                        <DashboardConfigProvider>
                            <DashboardCardsProvider>
                                <Navbar />

                                <main className="
                                    mx-auto w-full min-w-0
                                    max-w-6xl
                                    px-6 py-8 pt-28
                                ">
                                    {children}
                                </main>
                            </DashboardCardsProvider>
                        </DashboardConfigProvider>
                    </ThemeProvider>
                </LanguageProvider>
            </body>
        </html>
    );
}
