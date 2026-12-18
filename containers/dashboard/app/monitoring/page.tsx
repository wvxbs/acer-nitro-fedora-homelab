
"use client";

import type { CardProps } from "@/types/layout";
import type {
    DiskMetrics,
    DiskFilesystem,
    HostMetrics,
} from "@/types/metrics";

import Card from "@/components/ui/Card";
import CardContainer from "@/components/layout/CardContainer";
import Metric from "@/components/metrics/Metric";
import ProgressBar from "@/components/ui/ProgressBar";

import CpuMetrics from "@/app/monitoring/_components/CpuMetrics";
import GpuMetrics from "@/app/monitoring/_components/GpuMetrics";
import NetworkMetrics from "@/app/monitoring/_components/NetworkMetrics";
import DiskCard from "@/app/monitoring/_components/DiskCard";
import BackupCard from "@/app/monitoring/_components/BackupCard";

import { useLanguage } from "@/contexts/LanguageContext";
import {
    formatGigabytesFromBytes,
    formatMetricValue,
} from "@/lib/format";

import {
    MetricsProvider,
    useHostsMetrics,
    useMetricsReady,
    useCpuMetrics,
    useRamMetrics,
    useGpuMetrics,
} from "@/contexts/MetricsContext";

import { useDashboardConfig } from "@/contexts/DashboardConfigContext";

function findDiskForPath(
    disks: Record<string, DiskMetrics>,
    targetPath: string,
): {
    disk?: DiskMetrics;
    filesystem?: DiskFilesystem;
} {
    if (!targetPath) return {};

    let bestMatch: {
        disk: DiskMetrics;
        filesystem: DiskFilesystem;
    } | null = null;

    for (const disk of Object.values(disks)) {
        for (const filesystem of disk.filesystems ?? []) {
            const mountpoint =
                filesystem.mountpoint.replace(/\/$/, "") || "/";

            const matches =
                mountpoint === "/"
                    ? targetPath.startsWith("/")
                    : targetPath === mountpoint ||
                      targetPath.startsWith(`${mountpoint}/`);

            if (
                matches &&
                (!bestMatch ||
                    mountpoint.length >
                        (
                            bestMatch.filesystem.mountpoint.replace(
                                /\/$/,
                                "",
                            ) || "/"
                        ).length)
            ) {
                bestMatch = { disk, filesystem };
            }
        }
    }

    return bestMatch ?? {};
}

interface HostCardProps extends CardProps {
    hostId: string;
}

function CpuCard({ hostId, ...cardProps }: HostCardProps) {
    const cpu = useCpuMetrics(hostId);
    const ram = useRamMetrics(hostId);
    const { t } = useLanguage();

    if (!cpu || !ram) return null;

    const basicContent = (
        <div className="grid min-w-0 grid-cols-2 gap-3 text-sm font-semibold tabular-nums">
            <Metric
                label={t.monitoring.cpu.title}
                value={formatMetricValue(cpu.percent, "%")}
            />
            <Metric
                label={t.monitoring.cpu.ramLabel}
                value={formatMetricValue(ram.percent, "%")}
            />
        </div>
    );

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
            <CpuMetrics hostId={hostId} />
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? `cpu-${hostId}`}
            title={t.monitoring.cpu.title}
            subtitle={t.monitoring.cpu.subtitle}
            basicContent={basicContent}
            expandedContent={expandedContent}
        >
            <div className="grid min-w-0 grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                <Metric
                    label={t.monitoring.cpu.usage}
                    value={formatMetricValue(cpu.percent, "%")}
                />

                <Metric
                    label={t.monitoring.cpu.frequency}
                    value={formatMetricValue(cpu.freqMHz, " MHz", 0)}
                />

                <Metric
                    label={t.monitoring.cpu.temperature}
                    value={formatMetricValue(cpu.temperatureC, "°C", 0)}
                />

                <Metric
                    label={t.monitoring.cpu.power}
                    value={formatMetricValue(cpu.powerW, " W")}
                />

                <Metric
                    label={t.monitoring.cpu.ramInUse}
                    value={`${formatGigabytesFromBytes(ram.usedBytes)} / ${formatGigabytesFromBytes(ram.totalBytes)}`}
                >
                    <ProgressBar
                        value={Math.max(0, ram.percent ?? 0)}
                        className="col-span-1"
                        label={t.monitoring.cpu.ramUsageLabel}
                        suffix={formatMetricValue(ram.percent, "%")}
                    />
                </Metric>
            </div>
        </Card>
    );
}

function GpuCard({ hostId, ...cardProps }: HostCardProps) {
    const gpu = useGpuMetrics(hostId);
    const { t } = useLanguage();

    if (!gpu) return null;

    const vramPercent =
        gpu.vramUsedMiB != null &&
        gpu.vramTotalMiB != null &&
        gpu.vramTotalMiB > 0
            ? (gpu.vramUsedMiB / gpu.vramTotalMiB) * 100
            : null;

    const basicContent = (
        <div className="grid min-w-0 grid-cols-2 gap-3 text-sm font-semibold tabular-nums">
            <Metric
                label={t.monitoring.gpu.title}
                value={formatMetricValue(gpu.utilPercent, "%")}
            />
            <Metric
                label={t.monitoring.gpu.vramLabel}
                value={formatMetricValue(vramPercent, "%")}
            />
        </div>
    );

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
            <GpuMetrics hostId={hostId} />
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? `gpu-${hostId}`}
            title={t.monitoring.gpu.title}
            subtitle={t.monitoring.gpu.subtitle}
            basicContent={basicContent}
            expandedContent={expandedContent}
        >
            <div className="grid min-w-0 grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                <Metric
                    label={t.monitoring.gpu.usage}
                    value={formatMetricValue(gpu.utilPercent, "%")}
                />

                <Metric
                    label={t.monitoring.gpu.power}
                    value={formatMetricValue(gpu.powerW, " W")}
                />

                <Metric
                    label={t.monitoring.gpu.temperature}
                    value={formatMetricValue(gpu.temperatureC, "°C", 0)}
                />

                <Metric
                    label={t.monitoring.gpu.vramInUse}
                    value={`${formatMetricValue(
                        gpu.vramUsedMiB != null ? gpu.vramUsedMiB / 1024 : null,
                    )} / ${formatMetricValue(
                        gpu.vramTotalMiB != null ? gpu.vramTotalMiB / 1024 : null,
                    )} GB`}
                >
                    <ProgressBar
                        value={gpu.vramUsedMiB}
                        max={gpu.vramTotalMiB ?? 100}
                        className="col-span-1"
                        label={t.monitoring.gpu.vramUsageLabel}
                        suffix={formatMetricValue(vramPercent, "%")}
                    />
                </Metric>
            </div>
        </Card>
    );
}

export default function Monitoring() {
    return (
        <MetricsProvider>
            <MonitoringContent />
        </MetricsProvider>
    );
}

function MonitoringContent() {
    const ready = useMetricsReady();
    const hosts = useHostsMetrics();
    const { t } = useLanguage();
    const config = useDashboardConfig();

    if (!ready || !config) {
        return (
            <div className="
                mx-auto rounded-xl
                p-6 text-sm
                text-neutral-500
                dark:text-zinc-400
            ">
                {t.monitoring.waitingTelemetry}
            </div>
        );
    }

    if (hosts.length === 0) {
        return (
            <div className="
                mx-auto rounded-xl
                p-6 text-sm
                text-neutral-500
                dark:text-zinc-400
            ">
                {t.monitoring.waitingTelemetry}
            </div>
        );
    }

    const configuredVolumes = config.timeMachineVolumes ?? [];

    const cards = hosts.flatMap((host: HostMetrics) => {
        const disks = host.disks ?? {};
        const diskNames = Object.keys(disks);

        // Somente volumes configurados para este host.
        const hostVolumes = configuredVolumes.filter(
            volume => volume.hostId === host.id,
        );

        // O agente determina quais volumes estão efetivamente disponíveis.
        const receivedVolumes = host.timeMachine ?? {};

        const volumes = Object.entries(receivedVolumes)
            .filter(([volumeId]) =>
                hostVolumes.some(volume => volume.id === volumeId),
            )
            .map(([volumeId]) => {
                const configured = hostVolumes.find(
                    volume => volume.id === volumeId,
                );

                const path =
                    configured?.path ??
                    receivedVolumes[volumeId]?.path ??
                    "";

                return {
                    id: volumeId,
                    name: configured?.name ?? volumeId,
                    description: configured?.description ?? "",
                    ...findDiskForPath(disks, path),
                };
            });

        return [
            <CpuCard
                key={`cpu-${host.id}`}
                id={`cpu-${host.id}`}
                hostId={host.id}
            />,

            <GpuCard
                key={`gpu-${host.id}`}
                id={`gpu-${host.id}`}
                hostId={host.id}
            />,

            <NetworkMetrics
                key={`network-${host.id}`}
                id={`network-${host.id}`}
                hostId={host.id}
            />,

            ...volumes.map(volume => (
                <BackupCard
                    key={`backup-${host.id}-${volume.id}`}
                    id={`backup-${host.id}-${volume.id}`}
                    volumeId={volume.id}
                    hostId={host.id}
                    name={volume.name}
                    description={volume.description}
                    disk={volume.disk}
                    filesystem={volume.filesystem}
                />
            )),

            ...diskNames.map(name => (
                <DiskCard
                    key={`disk-${host.id}-${name}`}
                    id={`disk-${host.id}-${name}`}
                    hostId={host.id}
                    name={name}
                />
            )),
        ];
    });

    return (
        <div className="w-full">
            <CardContainer page="monitoring">
                {cards}
            </CardContainer>
        </div>
    );
}