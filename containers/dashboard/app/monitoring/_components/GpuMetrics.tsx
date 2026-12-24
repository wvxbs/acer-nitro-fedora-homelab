"use client";

import Metric from "@/components/metrics/Metric";
import ProgressBar from "@/components/ui/ProgressBar";
import Pill from "@/components/ui/Pill";
import MonitoringChart from "@/app/monitoring/_components/MonitoringChart";
import { useLanguage } from "@/contexts/LanguageContext";
import {
    formatGigabytesFromMiB,
    formatMetricValue,
} from "@/lib/format";

import { useGpuMetrics } from "@/contexts/MetricsContext";

interface GpuMetricsProps {
    hostId: string;
}

export default function GpuMetrics({ hostId }: GpuMetricsProps) {
    const gpu = useGpuMetrics(hostId);
    const { t } = useLanguage();

    if (!gpu) return null;

    const vramPercent =
        gpu.vramUsedMiB != null &&
        gpu.vramTotalMiB != null &&
        gpu.vramTotalMiB > 0
            ? (gpu.vramUsedMiB / gpu.vramTotalMiB) * 100
            : null;

    return (
        <div className="flex min-w-0 flex-col gap-5">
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
                        className="col-span-1"
                        label={t.monitoring.gpu.vramUsageLabel}
                        suffix={formatMetricValue(vramPercent, "%")}
                    />
                </Metric>
            </div>

            <section className="min-w-0 pt-4">
                <h3 className="mb-3 text-sm font-semibold">
                    {t.monitoring.gpu.stateAndClocks}
                </h3>

                {gpu.pstate && (
                    <div className="mb-3">
                        <Pill variant="accent">{gpu.pstate}</Pill>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                    <Metric
                        label={t.monitoring.gpu.pstate}
                        value={gpu.pstate ?? "—"}
                    />

                    <Metric
                        label={t.monitoring.gpu.graphicsClock}
                        value={formatMetricValue(gpu.graphicsClockMHz, " MHz", 0)}
                    />

                    <Metric
                        label={t.monitoring.gpu.memoryClock}
                        value={formatMetricValue(gpu.memoryClockMHz, " MHz", 0)}
                    />
                </div>
            </section>

            <section className="min-w-0">
                <h3 className="mb-3 text-sm font-semibold">
                    {t.monitoring.gpu.enginesUsage}
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Metric
                        label={t.monitoring.gpu.memoryController}
                        value={formatMetricValue(gpu.memoryUtilPercent, "%")}
                    />

                    <Metric
                        label={t.monitoring.gpu.encoder}
                        value={formatMetricValue(gpu.encoderUtilPercent, "%")}
                    />

                    <Metric
                        label={t.monitoring.gpu.decoder}
                        value={formatMetricValue(gpu.decoderUtilPercent, "%")}
                    />
                </div>
            </section>

            <section className="grid min-w-0 gap-5 lg:grid-cols-2">
                <MonitoringChart historyKey={`gpu:${hostId}:usage`} title={t.monitoring.gpu.usage} maxPoints={30}
                    series={[{ id: "gpu-usage", label: t.monitoring.gpu.usage, value: gpu.utilPercent, color: "var(--accent-500)" }]}
                    formatValue={value => `${value.toFixed(0)}%`} />
                <MonitoringChart historyKey={`gpu:${hostId}:power`} title={t.monitoring.gpu.power} maxPoints={30}
                    series={[{ id: "gpu-power", label: t.monitoring.gpu.power, value: gpu.powerW, color: "var(--accent-700)" }]}
                    formatValue={value => `${value.toFixed(1)} W`} />
                <MonitoringChart historyKey={`gpu:${hostId}:temperature`} title={t.monitoring.gpu.temperature} maxPoints={30}
                    series={[{ id: "gpu-temperature", label: t.monitoring.gpu.temperature, value: gpu.temperatureC, color: "var(--accent-500)" }]}
                    formatValue={value => `${value.toFixed(0)}°C`} />
                <MonitoringChart historyKey={`gpu:${hostId}:graphics-clock`} title={t.monitoring.gpu.graphicsClock} maxPoints={30}
                    series={[{ id: "gpu-graphics-clock", label: t.monitoring.gpu.graphicsClock, value: gpu.graphicsClockMHz, color: "var(--accent-700)" }]}
                    formatValue={value => `${value.toFixed(0)} MHz`} />
                <MonitoringChart historyKey={`gpu:${hostId}:memory-clock`} title={t.monitoring.gpu.memoryClock} maxPoints={30}
                    series={[{ id: "gpu-memory-clock", label: t.monitoring.gpu.memoryClock, value: gpu.memoryClockMHz, color: "var(--accent-500)" }]}
                    formatValue={value => `${value.toFixed(0)} MHz`} />
            </section>
        </div>
    );
}
