"use client";

import {
    createContext, useContext, useEffect, useState,
    type ReactNode,
} from "react";
import type {
    HostMetrics, MetricsResponse,
} from "@/types/metrics";

const MetricsContext = createContext<MetricsResponse | null>(null);

export function MetricsProvider({ children }: { children: ReactNode }) {
    const [data, setData] = useState<MetricsResponse | null>(null);

    useEffect(() => {
        let active = true;
        let timer: number | undefined;
        let controller: AbortController | undefined;

        async function refresh() {
            controller = new AbortController();
            try {
                const response = await fetch("/api/metrics", {
                    cache: "no-store", signal: controller.signal,
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const next = await response.json() as MetricsResponse;
                if (active) setData(next);
            } catch (error) {
                if (active) console.error("Erro ao consultar métricas:", error);
            } finally {
                if (active) timer = window.setTimeout(refresh, 2000);
            }
        }

        void refresh();
        return () => {
            active = false;
            controller?.abort();
            window.clearTimeout(timer);
        };
    }, []);

    return <MetricsContext.Provider value={data}>{children}</MetricsContext.Provider>;
}

export function useHostsMetrics(): HostMetrics[] {
    return useContext(MetricsContext)?.hosts ?? [];
}

export function useMetricsReady() {
    return useContext(MetricsContext) !== null;
}

function useHost(hostId: string) {
    return useHostsMetrics().find(host => host.id === hostId);
}

export function useCpuMetrics(hostId: string) {
    return useHost(hostId)?.cpu ?? null;
}

export function useGpuMetrics(hostId: string) {
    return useHost(hostId)?.gpu ?? null;
}

export function useTimeMachineMetrics(hostId: string, volumeId: string) {
    return useHost(hostId)?.timeMachine?.[volumeId] ?? null;
}
