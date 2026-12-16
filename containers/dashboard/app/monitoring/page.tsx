
"use client";

import type { CardProps, TimeMachineVolumeConfig } from "@/types/layout";
import type { DiskMetrics, DiskFilesystem } from "@/types/metrics";
import timeMachineVolumes from "@/public/time-machine.json";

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
    useDiskNames,
    useDisksMetrics,
    useMetricsReady,
    useCpuMetrics,
    useRamMetrics,
    useGpuMetrics,
} from "@/contexts/MetricsContext";

const configuredVolumes: TimeMachineVolumeConfig[] = timeMachineVolumes;

function findDiskForPath(
    disks: Record<string, DiskMetrics>,
    targetPath: string,
): {
    disk?: DiskMetrics;
    filesystem?: DiskFilesystem;
} {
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

function CpuCard(cardProps: CardProps) {
    const cpu = useCpuMetrics();
    const ram = useRamMetrics();
    const { t } = useLanguage();

    if (!cpu || !ram) return null;

    const basicContent = (
        <div className="grid min-w-0 grid-cols-2 gap-3 text-sm font-semibold tabular-nums">
            <Metric label={t.monitoring.cpu.title} value={formatMetricValue(cpu.percent, "%")} />
            <Metric label={t.monitoring.cpu.ramLabel} value={formatMetricValue(ram.percent, "%")} />
        </div>
    );

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
            <CpuMetrics />
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? "cpu"}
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

function GpuCard(cardProps: CardProps) {
    const gpu = useGpuMetrics();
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
            <Metric label={t.monitoring.gpu.title} value={formatMetricValue(gpu.utilPercent, "%")} />
            <Metric label={t.monitoring.gpu.vramLabel} value={formatMetricValue(vramPercent, "%")} />
        </div>
    );

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
            <GpuMetrics />
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? "gpu"}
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
    const diskNames = useDiskNames();
    const disks = useDisksMetrics();
    const { t } = useLanguage();

    if (!ready) {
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

    const volumeDescriptions = t.monitoring.timeMachine.volumes as Record<string, string>;

    const volumes = configuredVolumes.map((volume) => ({
        ...volume,
        description: volumeDescriptions[volume.id] ?? volume.description,
        ...findDiskForPath(disks, volume.path),
    }));

    return (
        <div className="w-full">
            <CardContainer page="monitoring">
                <CpuCard id="cpu" />

                <GpuCard id="gpu" />

                <NetworkMetrics id="network" />

                {volumes.map((volume) => (
                    <BackupCard
                        key={volume.id}
                        id={volume.id}
                        name={volume.name}
                        description={volume.description}
                        disk={volume.disk}
                        filesystem={volume.filesystem}
                    />
                ))}

                {diskNames.map((name) => (
                    <DiskCard
                        key={name}
                        id={`disk-${name}`}
                        name={name}
                    />
                ))}
            </CardContainer>
        </div>
    );
}