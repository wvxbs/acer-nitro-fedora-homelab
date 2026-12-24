"use client";

import {
    createContext, useContext, useEffect, useState,
    type ReactNode,
} from "react";
import type {
    HostMetrics, MetricHistory, MetricsResponse,
} from "@/types/metrics";

interface MetricsState {
    data: MetricsResponse | null;
    history: Record<string, MetricHistory>;
}

const MAX_HISTORY_POINTS = 30;
const INITIAL_STATE: MetricsState = { data: null, history: {} };
const MetricsContext = createContext<MetricsState>(INITIAL_STATE);

function appendHistory(
    history: Record<string, MetricHistory>,
    key: string,
    value: number | null | undefined,
) {
    const normalized = value != null && Number.isFinite(value) ? value : null;
    history[key] = [...(history[key] ?? []), normalized].slice(-MAX_HISTORY_POINTS);
}

function collectHistory(
    previous: Record<string, MetricHistory>,
    metrics: MetricsResponse,
) {
    const next = { ...previous };

    for (const host of metrics.hosts) {
        appendHistory(next, `cpu:${host.id}:power`, host.cpu.powerW);
        appendHistory(next, `cpu:${host.id}:temperature`, host.cpu.temperatureC);
        appendHistory(next, `cpu:${host.id}:frequency`, host.cpu.freqMHz);
        appendHistory(next, `cpu:${host.id}:ram`, host.cpu.ramPercent);
        appendHistory(next, `cpu:${host.id}:swap`, host.cpu.swapPercent);

        if (host.gpu) {
            appendHistory(next, `gpu:${host.id}:usage`, host.gpu.utilPercent);
            appendHistory(next, `gpu:${host.id}:power`, host.gpu.powerW);
            appendHistory(next, `gpu:${host.id}:temperature`, host.gpu.temperatureC);
            appendHistory(next, `gpu:${host.id}:graphics-clock`, host.gpu.graphicsClockMHz);
            appendHistory(next, `gpu:${host.id}:memory-clock`, host.gpu.memoryClockMHz);
        }
    }

    return next;
}

export function MetricsProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<MetricsState>(INITIAL_STATE);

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
                if (active) {
                    setState(current => ({
                        data: next,
                        history: collectHistory(current.history, next),
                    }));
                }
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

    return <MetricsContext.Provider value={state}>{children}</MetricsContext.Provider>;
}

export function useHostsMetrics(): HostMetrics[] {
    return useContext(MetricsContext).data?.hosts ?? [];
}

export function useMetricsReady() {
    return useContext(MetricsContext).data !== null;
}

export function useMetricHistory(key: string | undefined): MetricHistory {
    return useContext(MetricsContext).history[key ?? ""] ?? [];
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
