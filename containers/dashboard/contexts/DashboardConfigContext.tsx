"use client";

import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";

import type { DashboardConfig } from "@/types/layout";

const EMPTY_CONFIG: DashboardConfig = {
    services: [],
    samba: {
        url: "",
        windowsPath: "",
    },
    storage: [],
    timeMachineVolumes: [],
};

const DashboardConfigContext = createContext<DashboardConfig>(EMPTY_CONFIG);

export function DashboardConfigProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [config, setConfig] = useState<DashboardConfig>(EMPTY_CONFIG);

    useEffect(() => {
        const controller = new AbortController();

        async function loadConfig() {
            try {
                const response = await fetch("/api/config", {
                    cache: "no-store",
                    signal: controller.signal,
                });

                if (!response.ok) {
                    throw new Error("Dashboard config unavailable");
                }

                const value = (await response.json()) as DashboardConfig;

                setConfig(value);
            } catch (error) {
                if (error instanceof Error && error.name === "AbortError") {
                    return;
                }

                console.error("Failed to load dashboard config:", error);
            }
        }

        loadConfig();

        return () => controller.abort();
    }, []);

    return (
        <DashboardConfigContext.Provider value={config}>
            {children}
        </DashboardConfigContext.Provider>
    );
}

export function useDashboardConfig() {
    return useContext(DashboardConfigContext);
}
