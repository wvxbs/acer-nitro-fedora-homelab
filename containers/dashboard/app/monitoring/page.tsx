"use client";

import type { CardProps } from "@/types/layout";
import Card from "@/components/ui/Card";
import CardContainer from "@/components/layout/CardContainer";
import Metric from "@/components/metrics/Metric";
import ProgressBar from "@/components/ui/ProgressBar";
import MinecraftCard from "@/components/ui/MinecraftCard";
import ServiceMetricsCard from "@/components/ui/ServiceMetricsCard";
import MonitoringChart from "@/app/monitoring/_components/MonitoringChart";
import GpuMetrics from "@/app/monitoring/_components/GpuMetrics";
import BackupCard from "@/app/monitoring/_components/BackupCard";
import { useLanguage } from "@/contexts/LanguageContext";
import {
    formatGigabytesFromBytes,
    formatGigabytesFromMiB,
    formatMetricValue,
} from "@/lib/format";
import {
    MetricsProvider, useHostsMetrics, useMetricsReady,
    useCpuMetrics, useGpuMetrics,
} from "@/contexts/MetricsContext";
import { useDashboardConfig } from "@/contexts/DashboardConfigContext";
import { useEffect, useState } from "react";
import type { DockerMetricsResponse, ServiceMetricsResponse } from "@/types/layout";

interface HostCardProps extends CardProps {
    hostId: string;
}

function CpuCard({ hostId, ...cardProps }: HostCardProps) {
    const cpu = useCpuMetrics(hostId);
    const { t } = useLanguage();
    if (!cpu) return null;

    const ramPercent = cpu.ramPercent ?? null;
    const swapPercent = cpu.swapPercent ?? null;

    const basicContent = (
        <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
            <Metric label={t.monitoring.cpu.power}
                value={formatMetricValue(cpu.powerW, " W")} />
            <Metric label={t.monitoring.cpu.temperature}
                value={formatMetricValue(cpu.temperatureC, "°C", 0)} />
        </div>
    );

    const normalContent = (
        <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
            <Metric label={t.monitoring.cpu.power}
                value={formatMetricValue(cpu.powerW, " W")} />
            <Metric label={t.monitoring.cpu.temperature}
                value={formatMetricValue(cpu.temperatureC, "°C", 0)} />
            <Metric label={t.monitoring.cpu.frequency}
                value={formatMetricValue(cpu.freqMHz, " MHz", 0)} />
            <Metric label={t.monitoring.cpu.ram}
                value={`${formatGigabytesFromBytes(cpu.ramUsedBytes)} / ${formatGigabytesFromBytes(cpu.ramTotalBytes)}`}>
                <ProgressBar value={ramPercent} label={t.monitoring.cpu.ram} suffix={formatMetricValue(ramPercent, "%")} />
            </Metric>
            <Metric label={t.monitoring.cpu.swap}
                value={`${formatGigabytesFromBytes(cpu.swapUsedBytes)} / ${formatGigabytesFromBytes(cpu.swapTotalBytes)}`}>
                <ProgressBar value={swapPercent} label={t.monitoring.cpu.swap} suffix={formatMetricValue(swapPercent, "%")} />
            </Metric>
        </div>
    );

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
        <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
            <Metric label={t.monitoring.cpu.power}
                value={formatMetricValue(cpu.powerW, " W")} />
            <Metric label={t.monitoring.cpu.temperature}
                value={formatMetricValue(cpu.temperatureC, "°C", 0)} />
            <Metric label={t.monitoring.cpu.frequency}
                value={formatMetricValue(cpu.freqMHz, " MHz", 0)} />
            <Metric label={t.monitoring.cpu.ram}
                value={`${formatGigabytesFromBytes(cpu.ramUsedBytes)} / ${formatGigabytesFromBytes(cpu.ramTotalBytes)}`}>
                <ProgressBar value={ramPercent} label={t.monitoring.cpu.ram} suffix={formatMetricValue(ramPercent, "%")} />
            </Metric>
            <Metric label={t.monitoring.cpu.swap}
                value={`${formatGigabytesFromBytes(cpu.swapUsedBytes)} / ${formatGigabytesFromBytes(cpu.swapTotalBytes)}`}>
                <ProgressBar value={swapPercent} label={t.monitoring.cpu.swap} suffix={formatMetricValue(swapPercent, "%")} />
            </Metric>
        </div>
        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <MonitoringChart historyKey={`cpu:${hostId}:power`} title={t.monitoring.cpu.power} maxPoints={30}
                series={[{ id: "cpu-power", label: t.monitoring.cpu.power, value: cpu.powerW, color: "var(--accent-500)" }]}
                formatValue={value => `${value.toFixed(1)} W`} />
            <MonitoringChart historyKey={`cpu:${hostId}:temperature`} title={t.monitoring.cpu.temperature} maxPoints={30}
                series={[{ id: "cpu-temperature", label: t.monitoring.cpu.temperature, value: cpu.temperatureC, color: "var(--accent-700)" }]}
                formatValue={value => `${value.toFixed(0)}°C`} />
            <MonitoringChart historyKey={`cpu:${hostId}:frequency`} title={t.monitoring.cpu.frequency} maxPoints={30}
                series={[{ id: "cpu-frequency", label: t.monitoring.cpu.frequency, value: cpu.freqMHz, color: "var(--accent-500)" }]}
                formatValue={value => `${value.toFixed(0)} MHz`} />
            <MonitoringChart historyKey={`cpu:${hostId}:ram`} title={t.monitoring.cpu.ram} maxPoints={30}
                series={[{ id: "cpu-ram", label: t.monitoring.cpu.ram, value: cpu.ramPercent, color: "var(--accent-700)" }]}
                formatValue={value => `${value.toFixed(0)}%`} />
            <MonitoringChart historyKey={`cpu:${hostId}:swap`} title={t.monitoring.cpu.swap} maxPoints={30}
                series={[{ id: "cpu-swap", label: t.monitoring.cpu.swap, value: cpu.swapPercent, color: "var(--accent-500)" }]}
                formatValue={value => `${value.toFixed(0)}%`} />
        </div>
        </div>
    );

    return (
        <Card {...cardProps} title={t.monitoring.cpu.title}
            subtitle={`${hostId} · ${t.monitoring.cpu.subtitle}`}
            basicContent={basicContent} expandedContent={expandedContent}>
            {normalContent}
        </Card>
    );
}

function GpuCard({ hostId, ...cardProps }: HostCardProps) {
    const gpu = useGpuMetrics(hostId);
    const { t } = useLanguage();

    if (!gpu) return null;

    const basicContent = (
        <div className="grid min-w-0 grid-cols-2 gap-3 text-sm font-semibold tabular-nums">
            <Metric
                label={t.monitoring.gpu.power}
                value={formatMetricValue(gpu.powerW, " W")}
            />
            <Metric
                label={t.monitoring.gpu.temperature}
                value={formatMetricValue(gpu.temperatureC, "°C", 0)}
            />
        </div>
    );

    const vramPercent =
        gpu.vramUsedMiB != null &&
        gpu.vramTotalMiB != null &&
        gpu.vramTotalMiB > 0
            ? (gpu.vramUsedMiB / gpu.vramTotalMiB) * 100
            : null;

    const normalContent = (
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
                value={`${formatGigabytesFromMiB(gpu.vramUsedMiB)} / ${formatGigabytesFromMiB(gpu.vramTotalMiB)}`}
            >
                <ProgressBar
                    value={gpu.vramUsedMiB}
                    max={gpu.vramTotalMiB ?? 100}
                    label={t.monitoring.gpu.vramUsageLabel}
                    suffix={formatMetricValue(vramPercent, "%")}
                />
            </Metric>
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
            {normalContent}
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
    const [docker, setDocker] = useState<DockerMetricsResponse>({
        containers: {},
        minecraft: null,
    });
    const [serviceMetrics, setServiceMetrics] = useState<ServiceMetricsResponse>({ services: [] });

    useEffect(() => {
        let active = true;

        async function refreshDocker() {
            try {
                const response = await fetch("/api/docker", { cache: "no-store" });

                if (active && response.ok) {
                    setDocker(await response.json() as DockerMetricsResponse);
                }
            } catch {
                // Sem socket Docker, o card permanece oculto até o servidor ser detectado.
            }
        }

        void refreshDocker();
        const timer = window.setInterval(refreshDocker, 10000);

        return () => {
            active = false;
            window.clearInterval(timer);
        };
    }, []);

    useEffect(() => {
        let active = true;
        async function refreshServiceMetrics() {
            try {
                const response = await fetch("/api/service-metrics", { cache: "no-store" });
                if (active && response.ok) {
                    setServiceMetrics(await response.json() as ServiceMetricsResponse);
                }
            } catch {
                // Integrações indisponíveis não geram cards vazios.
            }
        }
        void refreshServiceMetrics();
        const timer = window.setInterval(refreshServiceMetrics, 30000);
        return () => { active = false; window.clearInterval(timer); };
    }, []);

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

    if (docker.minecraft) {
        cards.push(
            <MinecraftCard key="minecraft-java" metrics={docker.minecraft} />,
        );
    }

    cards.push(...serviceMetrics.services.map(metric => (
        <ServiceMetricsCard key={`service-metrics-${metric.id}`} metric={metric} />
    )));

    return <div className="w-full">
        <CardContainer page="monitoring">{cards}</CardContainer>
    </div>;
}
