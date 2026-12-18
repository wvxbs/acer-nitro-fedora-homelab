
import type { ReactNode } from "react";
import type { CardProps } from "@/types/layout";

export interface DiskFilesystem {
    partition: string;
    mountpoint: string;
    filesystem: string | null;
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    percent: number | null;
}

export interface DiskIO {
    readBytesPerSec: number | null;
    writeBytesPerSec: number | null;
    readIOPS: number | null;
    writeIOPS: number | null;
    utilPercent: number | null;
    totalReadBytes: number | null;
    totalWriteBytes: number | null;
}

export type DiskSmartState =
    | "ready"
    | "standby"
    | "unsupported"
    | "error";

export interface DiskSmart {
    available: boolean;
    state: DiskSmartState;
    health: boolean | null;
    temperatureC: number | null;
    powerOnHours: number | null;
    percentageUsed: number | null;
    availableSparePercent: number | null;
    criticalWarning: number | null;
    reallocatedSectors: number | null;
    pendingSectors: number | null;
    uncorrectableSectors: number | null;
    dataUnitsWritten: number | null;
    dataUnitsRead: number | null;
}

export interface DiskMetrics {
    name: string;
    model: string | null;
    serial: string | null;
    sizeBytes: number;
    type: string;
    rotational: boolean | null;
    filesystems: DiskFilesystem[];
    io: DiskIO;
    smart: DiskSmart;
}

export interface CpuCoreMetrics {
    core: number;
    utilPercent: number | null;
    freqMHz: number | null;
    maxFreqMHz: number | null;
}

export interface CpuLoadAverage {
    "1m": number | null;
    "5m": number | null;
    "15m": number | null;
}

export interface CpuMetricsData {
    percent: number | null;
    temperatureC: number | null;
    powerW: number | null;
    freqMHz?: number | null;
    maxFreqMHz?: number | null;
    loadAverage?: CpuLoadAverage;
    processes?: number | null;
    threads?: number | null;
    running?: number | null;
    blocked?: number | null;
    cores?: CpuCoreMetrics[];
}

export interface RamMetricsData {
    usedBytes: number | null;
    totalBytes: number | null;
    percent: number | null;
}

export interface GpuMetricsData {
    utilPercent: number | null;
    temperatureC: number | null;
    powerW: number | null;
    vramUsedMiB: number | null;
    vramTotalMiB: number | null;
    pstate?: string | null;
    graphicsClockMHz?: number | null;
    memoryClockMHz?: number | null;
    memoryUtilPercent?: number | null;
    encoderUtilPercent?: number | null;
    decoderUtilPercent?: number | null;
}

export interface NetworkInterfaceInfo {
    name: string;
    type: "ethernet" | "wifi";
    speedMbps: number | null;
    duplex: "full" | "half" | null;
    state: string;
}

export interface NetworkMetrics {
    rxBytesPerSec: number | null;
    txBytesPerSec: number | null;
    rxTotalBytes: number | null;
    txTotalBytes: number | null;
    interfaces: string[];
    interfaceDetails?: NetworkInterfaceInfo[];
}

export type AgentGroupStatus = string;
export type AgentTimestamp = number | string | null;

export interface AgentGroupMetrics {
    status: AgentGroupStatus;
    expectedIntervalSec: number | null;
    lastSuccessAt: AgentTimestamp;
    lastAttemptAt: AgentTimestamp;
    lastDurationMs: number | null;
    consecutiveFailures: number;
    lastError: string | null;
    lastErrorAt: AgentTimestamp;
}

export interface AgentGroups {
    cpu: AgentGroupMetrics;
    ram: AgentGroupMetrics;
    network: AgentGroupMetrics;
    disksIo: AgentGroupMetrics;
    temperature: AgentGroupMetrics;
    gpu: AgentGroupMetrics;
    disksDiscovery: AgentGroupMetrics;
}

export interface AgentMetrics {
    startedAt: AgentTimestamp;
    uptimeSec: number | null;
    groups: AgentGroups;
}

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

/** Métricas retornadas individualmente por cada agente. */
export interface MetricsProps {
    cpu: CpuMetricsData;
    ram: RamMetricsData;
    gpu: GpuMetricsData;
    disks: Record<string, DiskMetrics>;
    timestamp: AgentTimestamp;
    network: NetworkMetrics;
    agent?: AgentMetrics;
    timeMachine?: Record<string, TimeMachineVolumeInfo>;
}

/** Métricas de um host identificado pela API. */
export interface HostMetrics extends MetricsProps {
    id: string;
    name: string;
}

/** Resposta da API: cada máquina mantém suas próprias métricas. */
export interface MetricsResponse {
    hosts: HostMetrics[];
}

export interface MetricValueProps {
    label: string;
    value: string;
    children?: ReactNode;
}

export interface DiskCardProps extends CardProps {
    name: string;
    hostId: string;
}

export interface ChartSeries {
    id: string;
    label: string;
    value: number | null | undefined;
    color: string;
}

export interface ChartProps {
    series: ChartSeries[];
    formatValue?: (value: number) => string;
    maxPoints?: number;
}