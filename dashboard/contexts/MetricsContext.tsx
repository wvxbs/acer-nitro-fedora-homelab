"use client";

import {
    createContext,
    useContext,
    useEffect,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from "react";

import type { MetricsProps } from "@/types/metrics";

type CpuData = MetricsProps["cpu"];
type RamData = MetricsProps["ram"];
type GpuData = MetricsProps["gpu"];
type NetworkData = MetricsProps["network"];
type DiskData = MetricsProps["disks"][string];
type AgentData = NonNullable<MetricsProps["agent"]>;
type AgentGroupName = keyof AgentData["groups"];
type AgentGroupData = AgentData["groups"][AgentGroupName];
type TimestampData = MetricsProps["timestamp"];

export interface TimeMachineVolumeInfo {
    path?: string;
    exists?: boolean;
    bundleName?: string | null;
    bandsCount?: number | null;
    lastSyncAt?: number | null;
    lastSessionBytes?: number | null;
    lastSessionEndedAt?: number | null;
    activeSessionBytes?: number;
}

type ExtendedMetricsProps = MetricsProps & {
    timeMachine?: Record<string, TimeMachineVolumeInfo>;
};

type MetricKey =
    | "cpu"
    | "ram"
    | "gpu"
    | "network"
    | "disks"
    | "disk-list"
    | "time-machine"
    | "ready"
    | "agent"
    | "timestamp"
    | `agent-group:${AgentGroupName}`
    | `disk:${string}`;

type Listener = () => void;

const AGENT_GROUPS: AgentGroupName[] = [
    "cpu",
    "ram",
    "network",
    "disksIo",
    "temperature",
    "gpu",
    "disksDiscovery",
];

function createMetricsStore() {
    let cpu: CpuData | null = null;
    let ram: RamData | null = null;
    let gpu: GpuData | null = null;
    let network: NetworkData | null = null;

    let disks: Record<string, DiskData> = {};
    let diskNames: string[] = [];

    let timeMachine: Record<string, TimeMachineVolumeInfo> = {};

    let agent: AgentData | null = null;
    let timestamp: TimestampData = null;

    let ready = false;

    const listeners = new Map<MetricKey, Set<Listener>>();

    function notify(key: MetricKey) {
        listeners.get(key)?.forEach(listener => listener());
    }

    function subscribe(key: MetricKey, listener: Listener) {
        let group = listeners.get(key);

        if (!group) {
            group = new Set();
            listeners.set(key, group);
        }

        group.add(listener);

        return () => {
            group?.delete(listener);

            if (group?.size === 0) {
                listeners.delete(key);
            }
        };
    }

    function getSnapshot(key: MetricKey) {
        switch (key) {
            case "cpu":
                return cpu;

            case "ram":
                return ram;

            case "gpu":
                return gpu;

            case "network":
                return network;

            case "disk-list":
                return diskNames;

            case "time-machine":
                return timeMachine;

            case "ready":
                return ready;

            case "agent":
                return agent;

            case "timestamp":
                return timestamp;

            case "disks":
                return disks;

            default:
                if (key.startsWith("disk:")) {
                    return disks[key.slice(5)] ?? null;
                }

                if (key.startsWith("agent-group:")) {
                    const group = key.slice(
                        "agent-group:".length,
                    ) as AgentGroupName;

                    return agent?.groups?.[group] ?? null;
                }

                return null;
        }
    }

    function setSnapshot(next: ExtendedMetricsProps) {
        cpu = next.cpu;
        ram = next.ram;
        gpu = next.gpu;
        network = next.network;

        notify("cpu");
        notify("ram");
        notify("gpu");
        notify("network");

        // Discos
        const nextDisks = next.disks ?? {};
        const nextNames = Object.keys(nextDisks);

        const namesChanged =
            diskNames.length !== nextNames.length ||
            diskNames.some(
                (name, index) => name !== nextNames[index],
            );

        const affectedDisks = new Set([
            ...Object.keys(disks),
            ...nextNames,
        ]);

        disks = nextDisks;
        notify("disks");

        if (namesChanged) {
            diskNames = nextNames;
            notify("disk-list");
        }

        affectedDisks.forEach(name => {
            notify(`disk:${name}`);
        });

        // Time Machine
        timeMachine = next.timeMachine ?? {};
        notify("time-machine");

        // Diagnóstico do agente
        agent = next.agent ?? null;

        notify("agent");

        AGENT_GROUPS.forEach(group => {
            notify(`agent-group:${group}`);
        });

        // Timestamp da coleta
        timestamp = next.timestamp ?? null;
        notify("timestamp");

        // Estado inicial
        if (!ready) {
            ready = true;
            notify("ready");
        }
    }

    return {
        subscribe,
        getSnapshot,
        setSnapshot,
    };
}

type MetricsStore = ReturnType<typeof createMetricsStore>;

const MetricsContext = createContext<MetricsStore | null>(null);

export function MetricsProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [store] = useState(createMetricsStore);

    useEffect(() => {
        let active = true;
        let timer: number | undefined;
        let controller: AbortController | null = null;

        async function refresh() {
            controller?.abort();
            controller = new AbortController();

            try {
                const response = await fetch("/api/metrics", {
                    cache: "no-store",
                    signal: controller.signal,
                });

                if (!response.ok) {
                    throw new Error("Metrics unavailable");
                }

                const next = await response.json() as ExtendedMetricsProps;

                if (active) {
                    store.setSnapshot(next);
                }
            } catch (error) {
                if (
                    active &&
                    !(error instanceof DOMException &&
                        error.name === "AbortError")
                ) {
                    console.error(
                        "Erro ao consultar métricas:",
                        error,
                    );
                }
            } finally {
                if (active) {
                    timer = window.setTimeout(refresh, 2000);
                }
            }
        }

        void refresh();

        return () => {
            active = false;
            controller?.abort();

            if (timer != null) {
                window.clearTimeout(timer);
            }
        };
    }, [store]);

    return (
        <MetricsContext.Provider value={store}>
            {children}
        </MetricsContext.Provider>
    );
}

function useStore() {
    const store = useContext(MetricsContext);

    if (!store) {
        throw new Error(
            "Metrics hooks must be used within MetricsProvider",
        );
    }

    return store;
}

function useMetric<T>(key: MetricKey): T | null {
    const store = useStore();

    return useSyncExternalStore(
        listener => store.subscribe(key, listener),
        () => store.getSnapshot(key) as T | null,
        () => null,
    );
}

// Métricas operacionais

export function useCpuMetrics() {
    return useMetric<CpuData>("cpu");
}

export function useRamMetrics() {
    return useMetric<RamData>("ram");
}

export function useGpuMetrics() {
    return useMetric<GpuData>("gpu");
}

export function useNetworkMetrics() {
    return useMetric<NetworkData>("network");
}

export function useDiskNames() {
    return useMetric<string[]>("disk-list") ?? [];
}

export function useDiskMetrics(name: string) {
    return useMetric<DiskData>(`disk:${name}`);
}

export function useDisksMetrics() {
    return useMetric<Record<string, DiskData>>("disks") ?? {};
}

export function useTimeMachineMetrics(volumeId: string) {
    const all = useMetric<Record<string, TimeMachineVolumeInfo>>("time-machine");
    return all?.[volumeId] ?? null;
}

// Diagnóstico do agente

export function useAgentMetrics() {
    return useMetric<AgentData>("agent");
}

export function useAgentGroupMetrics(group: AgentGroupName) {
    return useMetric<AgentGroupData>(`agent-group:${group}`);
}

// Timestamp da coleta

export function useMetricsTimestamp() {
    return useMetric<TimestampData>("timestamp");
}

// Estado de inicialização

export function useMetricsReady() {
    const store = useStore();

    return useSyncExternalStore(
        listener => store.subscribe("ready", listener),
        () => store.getSnapshot("ready") as boolean,
        () => false,
    );
}