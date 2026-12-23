"use client";

import type { CardProps } from "@/types/layout";
import Card from "@/components/ui/Card";
import CardContainer from "@/components/layout/CardContainer";
import Metric from "@/components/metrics/Metric";
import ProgressBar from "@/components/ui/ProgressBar";
import GpuMetrics from "@/app/monitoring/_components/GpuMetrics";
import BackupCard from "@/app/monitoring/_components/BackupCard";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatMetricValue } from "@/lib/format";
import {
    MetricsProvider, useHostsMetrics, useMetricsReady,
    useCpuMetrics, useGpuMetrics,
} from "@/contexts/MetricsContext";
import { useDashboardConfig } from "@/contexts/DashboardConfigContext";

interface HostCardProps extends CardProps {
    hostId: string;
}

function CpuCard({ hostId, ...cardProps }: HostCardProps) {
    const cpu = useCpuMetrics(hostId);
    const { t } = useLanguage();
    if (!cpu) return null;

    const content = (
        <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
            <Metric label={t.monitoring.cpu.power}
                value={formatMetricValue(cpu.powerW, " W")} />
            <Metric label={t.monitoring.cpu.temperature}
                value={formatMetricValue(cpu.temperatureC, "°C", 0)} />
            <Metric label={t.monitoring.cpu.frequency}
                value={formatMetricValue(cpu.freqMHz, " MHz", 0)} />
        </div>
    );

    return (
        <Card {...cardProps} title={t.monitoring.cpu.title}
            subtitle={`${hostId} · ${t.monitoring.cpu.subtitle}`}
            basicContent={content} expandedContent={content}>
            {content}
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
            subtitle={`${hostId} · ${t.monitoring.gpu.subtitle}`}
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
    return <MetricsProvider><MonitoringContent /></MetricsProvider>;
}

function MonitoringContent() {
    const ready = useMetricsReady();
    const hosts = useHostsMetrics();
    const { t } = useLanguage();
    const config = useDashboardConfig();

    if (!ready || !config || !hosts.length) {
        return <div className="p-6 text-sm text-neutral-500">
            {t.monitoring.waitingTelemetry}
        </div>;
    }

    const cards = hosts.flatMap(host => [
        <CpuCard key={`cpu-${host.id}`} id={`cpu-${host.id}`} hostId={host.id} />,
        ...(host.gpuAvailable && host.gpu ? [
            <GpuCard key={`gpu-${host.id}`} id={`gpu-${host.id}`} hostId={host.id} />,
        ] : []),
        ...(config.timeMachineVolumes ?? [])
            .filter(volume => volume.hostId === host.id && host.timeMachine?.[volume.id])
            .map(volume => <BackupCard
                key={`backup-${host.id}-${volume.id}`}
                id={`backup-${host.id}-${volume.id}`}
                hostId={host.id} volumeId={volume.id}
                name={volume.name} description={volume.description}
            />),
    ]);

    return <div className="w-full">
        <CardContainer page="monitoring">{cards}</CardContainer>
    </div>;
}
