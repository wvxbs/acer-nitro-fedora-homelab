export interface DiskFilesystem {
    partition: string;
    mountpoint: string;
    filesystem: string | null;
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    percent: number | null;
}


export interface CpuMetricsData {
    temperatureC: number | null;
    powerW: number | null;
    powerLimitW?: number | null;
    freqMHz: number | null;
    maxFreqMHz?: number | null;
    ramUsedBytes?: number | null;
    ramTotalBytes?: number | null;
    ramPercent?: number | null;
    swapUsedBytes?: number | null;
    swapTotalBytes?: number | null;
    swapPercent?: number | null;
}

export interface GpuMetricsData {
    utilPercent: number | null;
    temperatureC: number | null;
    powerW: number | null;
    powerLimitW?: number | null;
    vramUsedMiB: number | null;
    vramTotalMiB: number | null;
    pstate?: string | null;
    graphicsClockMHz?: number | null;
    memoryClockMHz?: number | null;
    graphicsClockMaxMHz?: number | null;
    memoryClockMaxMHz?: number | null;
    memoryUtilPercent?: number | null;
    encoderUtilPercent?: number | null;
    decoderUtilPercent?: number | null;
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
    active?: boolean | null;
    filesystem?: DiskFilesystem | null;
    io?: {
        readBytesPerSec: number;
        writeBytesPerSec: number;
    } | null;
}

export interface MetricsProps {
    cpu: CpuMetricsData;
    gpuAvailable: boolean;
    gpu: GpuMetricsData | null;
    timeMachine: Record<string, TimeMachineVolumeInfo>;
    timestamp: number | null;
}

export interface HostMetrics extends MetricsProps {
    id: string;
    name: string;
}

export interface MetricsResponse {
    hosts: HostMetrics[];
}

export interface MetricValueProps {
    label: string;
    value: string;
    children?: import("react").ReactNode;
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
    title?: string;
    history?: MetricHistory;
}

export type MetricHistory = Array<number | null>;
