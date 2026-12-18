import type React from "react";
import type { DiskMetrics, DiskFilesystem } from "./metrics";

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

export interface VolumeCardProps extends CardProps {
    name: string;
    description: string;
    disk: DiskMetrics | undefined;
    filesystem: DiskFilesystem | undefined;
}

export interface LinkCardProps extends CardProps {
    href?: string;
    tags?: string[];
    url?: string;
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
}

export interface TimeMachineVolumeConfig {
    hostId: string;
    id: string;
    name: string;
    path: string;
    description: string;
}

export interface SambaConfig {
    url: string;
    windowsPath: string;
}

export interface DashboardConfig {
    services: DashboardService[];
    samba: SambaConfig;
    timeMachineVolumes: TimeMachineVolumeConfig[];
}

export interface ManagedCardProps extends CardProps {
    id: string;
}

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
