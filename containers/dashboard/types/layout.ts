import type React from "react";


// Layout

export interface ContainerProps {
    children: React.ReactNode;
    page?: string;
}

export interface CardProps {
    id?: string;
    title?: string;
    desc?: string;
    subtitle?: string;

    expandedClassName?: string;
    fullExpandedClassName?: string;
    className?: string;
    contentClassName?: string;

    children?: React.ReactNode;
    basicContent?: React.ReactNode;
    expandedContent?: React.ReactNode;

    dragging?: boolean;
    dragOver?: boolean;

    onDragStart?: (event: React.DragEvent<HTMLElement>) => void;
    onDragOver?: (event: React.DragEvent<HTMLElement>) => void;
    onDragLeave?: (event: React.DragEvent<HTMLElement>) => void;
    onDrop?: (event: React.DragEvent<HTMLElement>) => void;
    onDragEnd?: () => void;

    gridColumns?: number;
    onRowSpanChange?: () => void;

    canHide?: boolean;
    canMinimize?: boolean;
    canExpand?: boolean;
}

export interface ManagedCardProps extends CardProps {
    id: string;
}

// Components

export interface VolumeCardProps extends CardProps {
    name: string;
    description: string;
}


export interface LinkCardProps extends CardProps {
    href?: string;
    url?: string;
    tags?: string[];
    health?: ContainerHealth;
}

export interface ButtonProps {
    children: React.ReactNode;
    href?: string;
    onClick?: () => void;
    variant?: "default" | "outline" | "ghost";
    className?: string;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    style?: React.CSSProperties;
    ariaLabel?: string;
    ariaPressed?: boolean;
}

export interface ProgressBarProps {
    value: number | null | undefined;
    max?: number;
    className?: string;
    trackClassName?: string;
    indicatorClassName?: string;
    label?: string;
    suffix?: string;
}

export interface MetricValueProps {
    label: string;
    value: string;
    children?: React.ReactNode;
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

// Configuration

export interface RouteConfig {
    id?: string;
    name: string;
    path: string;
}

export interface DashboardService {
    name: string;
    url: string;
    desc?: string;
    tags: string[];
    container?: string;
}

export interface ContainerHealth {
    state: string;
    status: string;
    health: string | null;
}

export interface MinecraftMetrics extends ContainerHealth {
    cpuPercent: number | null;
    memoryUsageBytes: number | null;
    memoryLimitBytes: number | null;
    playersOnline: number | null;
    maxPlayers: number | null;
    playerNames: string[];
    tps: number | null;
}

export interface DockerMetricsResponse {
    containers: Record<string, ContainerHealth>;
    minecraft: MinecraftMetrics | null;
}

export interface ServiceMetricPoint {
    label: string;
    value: string | number;
}

export interface ServiceMetrics {
    id: string;
    name: string;
    source: "public" | "token";
    status: "ok" | "unavailable";
    points: ServiceMetricPoint[];
}

export interface ServiceMetricsResponse {
    services: ServiceMetrics[];
}

export interface TimeMachineVolumeConfig {
    id: string;
    name: string;
    description: string;
    path: string;
    hostId: string;
}

export interface SambaConfig {
    url: string;
    windowsPath: string;
}

export interface StorageLink {
    id: string;
    name: string;
    description?: string;
    url: string;
    windowsPath?: string;
    bonjour: string;
}

export interface DashboardConfig {
    services: DashboardService[];
    samba: SambaConfig;
    storage: StorageLink[];
    timeMachineVolumes: TimeMachineVolumeConfig[];
}

// UI

export type PillVariant =
    | "default"
    | "accent"
    | "success"
    | "warning"
    | "danger"
    | "neutral";

export interface PillProps {
    children: React.ReactNode;
    variant?: PillVariant;
    className?: string;
}
