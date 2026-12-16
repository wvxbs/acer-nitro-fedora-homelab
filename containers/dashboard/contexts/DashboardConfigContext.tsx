"use client";

import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";

import type { DashboardConfig } from "@/types/layout";

const DashboardConfigContext = createContext<DashboardConfig | null>(null);

export function DashboardConfigProvider({ children }: { children: ReactNode }) {
    const [config, setConfig] = useState<DashboardConfig | null>(null);

    useEffect(() => {
        let active = true;

        fetch("/api/config", { cache: "no-store" })
            .then(response => {
                if (!response.ok) throw new Error("Dashboard config unavailable");
                return response.json() as Promise<DashboardConfig>;
            })
            .then(value => {
                if (active) setConfig(value);
            })
            .catch(() => {
                if (active) {
                    setConfig({ services: [], samba: { url: "", windowsPath: "" }, timeMachineVolumes: [] });
                }
            });

        return () => {
            active = false;
        };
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
