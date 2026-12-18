"use client";

import {
    createContext,
    useContext,
    useEffect,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from "react";

import type {
    HostMetrics,
    MetricsResponse,
    AgentGroupMetrics,
    AgentMetrics,
    AgentTimestamp,
    CpuMetricsData,
    GpuMetricsData,
    NetworkMetrics,
    RamMetricsData,
    DiskMetrics,
    TimeMachineVolumeInfo,
} from "@/types/metrics";

type AgentGroupName = keyof AgentMetrics["groups"];
type AgentGroupData = AgentGroupMetrics;

type MetricKey =
    | "cpu"
    | "ram"
    | "gpu"
    | "network"
    | "disks"
    | "disk-list"
    | "time-machine"
    | "agent"
    | "timestamp"
    | `agent-group:${AgentGroupName}`
    | `disk:${string}`;

type Listener = () => void;

const EMPTY_HOSTS: HostMetrics[] = [];
const EMPTY_DISKS: Record<string, DiskMetrics> = {};
const EMPTY_DISK_NAMES: string[] = [];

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
    let hosts: HostMetrics[] = [];
    let hostsById = new Map<string, HostMetrics>();

    // Cache estável para os nomes dos discos de cada host.
    let diskNamesByHost = new Map<string, string[]>();

    let ready = false;

    const listeners = new Map<string, Set<Listener>>();

    const HOSTS_KEY = "__hosts__";
    const READY_KEY = "__ready__";

    function hostMetricKey(
        hostId: string,
        key: MetricKey,
    ) {
        return `${hostId}\0${key}`;
    }

    function notify(key: string) {
        listeners.get(key)?.forEach(listener => listener());
    }

    function notifyHost(hostId: string) {
        const prefix = `${hostId}\0`;

        for (const [key, group] of listeners) {
            if (key.startsWith(prefix)) {
                group.forEach(listener => listener());
            }
        }
    }

    function subscribe(
        key: string,
        listener: Listener,
    ) {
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

    function subscribeHost(
        hostId: string,
        key: MetricKey,
        listener: Listener,
    ) {
        return subscribe(
            hostMetricKey(hostId, key),
            listener,
        );
    }

    function getSnapshot(
        key: string,
        hostId?: string,
    ): unknown {
        if (key === HOSTS_KEY) {
            return hosts;
        }

        if (key === READY_KEY) {
            return ready;
        }

        if (!hostId) {
            return null;
        }

        const host = hostsById.get(hostId);

        if (!host) {
            switch (key) {
                case "disk-list":
                    return EMPTY_DISK_NAMES;

                case "disks":
                    return EMPTY_DISKS;

                default:
                    return null;
            }
        }

        switch (key as MetricKey) {
            case "cpu":
                return host.cpu;

            case "ram":
                return host.ram;

            case "gpu":
                return host.gpu;

            case "network":
                return host.network;

            case "disk-list":
                return diskNamesByHost.get(hostId)
                    ?? EMPTY_DISK_NAMES;

            case "disks":
                return host.disks ?? EMPTY_DISKS;

            case "time-machine":
                return host.timeMachine ?? null;

            case "agent":
                return host.agent ?? null;

            case "timestamp":
                return host.timestamp ?? null;

            default:
                if (key.startsWith("disk:")) {
                    const diskName = key.slice(5);
                    return host.disks?.[diskName] ?? null;
                }

                if (key.startsWith("agent-group:")) {
                    const group = key.slice(
                        "agent-group:".length,
                    ) as AgentGroupName;

                    return host.agent?.groups?.[group] ?? null;
                }

                return null;
        }
    }

    function setSnapshot(next: MetricsResponse) {
        const nextHosts = Array.isArray(next.hosts)
            ? next.hosts
            : [];

        const previousIds = new Set(hostsById.keys());

        const nextMap = new Map(
            nextHosts.map(host => [host.id, host]),
        );

        const affectedIds = new Set([
            ...previousIds,
            ...nextMap.keys(),
        ]);

        // Atualiza o cache de nomes dos discos por host.
        const nextDiskNames = new Map<string, string[]>();

        nextHosts.forEach(host => {
            const names = Object.keys(host.disks ?? {});

            nextDiskNames.set(
                host.id,
                names.length > 0
                    ? names
                    : EMPTY_DISK_NAMES,
            );
        });

        hosts = nextHosts;
        hostsById = nextMap;
        diskNamesByHost = nextDiskNames;

        // Atualiza os hooks de cada host separadamente.
        affectedIds.forEach(hostId => {
            notifyHost(hostId);
        });

        // Atualiza componentes que listam os hosts.
        notify(HOSTS_KEY);

        if (!ready) {
            ready = true;
            notify(READY_KEY);
        }
    }

    return {
        subscribe,
        subscribeHost,
        getSnapshot,
        setSnapshot,
        HOSTS_KEY,
        READY_KEY,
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
                    throw new Error(
                        `Metrics unavailable: HTTP ${response.status}`,
                    );
                }

                const next = await response.json() as MetricsResponse;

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

function useMetric<T>(
    hostId: string,
    key: MetricKey,
): T | null {
    const store = useStore();

    return useSyncExternalStore(
        listener => store.subscribeHost(hostId, key, listener),
        () => store.getSnapshot(key, hostId) as T | null,
        () => null,
    );
}

/** Lista de hosts disponíveis. */
export function useHostsMetrics(): HostMetrics[] {
    const store = useStore();

    return useSyncExternalStore(
        listener => store.subscribe(store.HOSTS_KEY, listener),
        () => store.getSnapshot(store.HOSTS_KEY) as HostMetrics[],
        () => EMPTY_HOSTS,
    );
}

/** Métricas operacionais por host. */

export function useCpuMetrics(hostId: string) {
    return useMetric<CpuMetricsData>(hostId, "cpu");
}

export function useRamMetrics(hostId: string) {
    return useMetric<RamMetricsData>(hostId, "ram");
}

export function useGpuMetrics(hostId: string) {
    return useMetric<GpuMetricsData>(hostId, "gpu");
}

export function useNetworkMetrics(hostId: string) {
    return useMetric<NetworkMetrics>(hostId, "network");
}

export function useDiskNames(hostId: string): string[] {
    return useMetric<string[]>(hostId, "disk-list")
        ?? EMPTY_DISK_NAMES;
}

export function useDiskMetrics(
    hostId: string,
    name: string,
) {
    return useMetric<DiskMetrics>(
        hostId,
        `disk:${name}`,
    );
}

export function useDisksMetrics(hostId: string) {
    return useMetric<Record<string, DiskMetrics>>(
        hostId,
        "disks",
    ) ?? EMPTY_DISKS;
}

export function useTimeMachineMetrics(
    hostId: string,
    volumeId: string,
): TimeMachineVolumeInfo | null {
    const all = useMetric<
        Record<string, TimeMachineVolumeInfo>
    >(hostId, "time-machine");

    return all?.[volumeId] ?? null;
}

/** Diagnóstico do agente por host. */

export function useAgentMetrics(hostId: string) {
    return useMetric<AgentMetrics>(hostId, "agent");
}

export function useAgentGroupMetrics(
    hostId: string,
    group: AgentGroupName,
) {
    return useMetric<AgentGroupData>(
        hostId,
        `agent-group:${group}`,
    );
}

/** Timestamp da coleta por host. */

export function useMetricsTimestamp(hostId: string) {
    return useMetric<AgentTimestamp>(hostId, "timestamp");
}

/** Estado global de inicialização. */

export function useMetricsReady() {
    const store = useStore();

    return useSyncExternalStore(
        listener => store.subscribe(store.READY_KEY, listener),
        () => store.getSnapshot(store.READY_KEY) as boolean,
        () => false,
    );
}