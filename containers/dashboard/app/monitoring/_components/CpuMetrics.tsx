
"use client";

import Metric from "@/components/metrics/Metric";
import ProgressBar from "@/components/ui/ProgressBar";
import { useLanguage } from "@/contexts/LanguageContext";
import {
    formatGigabytesFromBytes,
    formatMetricValue,
} from "@/lib/format";

import {
    useCpuMetrics,
    useRamMetrics,
} from "@/contexts/MetricsContext";

interface CpuMetricsProps {
    hostId: string;
}

export default function CpuMetrics({ hostId }: CpuMetricsProps) {
    const cpu = useCpuMetrics(hostId);
    const ram = useRamMetrics(hostId);
    const { t, format } = useLanguage();

    if (!cpu || !ram) return null;

    const load = cpu.loadAverage;
    const cores = cpu.cores ?? [];

    return (
        <div className="flex min-w-0 flex-col gap-5">
            <div className="grid min-w-0 grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                <Metric
                    label={t.monitoring.cpu.usage}
                    value={formatMetricValue(cpu.percent, "%")}
                />

                <Metric
                    label={t.monitoring.cpu.frequency}
                    value={
                        cpu.freqMHz == null
                            ? "—"
                            : `${formatMetricValue(cpu.freqMHz, " MHz", 0)}${
                                cpu.maxFreqMHz != null
                                    ? ` / ${formatMetricValue(cpu.maxFreqMHz, " MHz", 0)}`
                                    : ""
                            }`
                    }
                />

                <Metric
                    label={t.monitoring.cpu.power}
                    value={formatMetricValue(cpu.powerW, " W")}
                />

                <Metric
                    label={t.monitoring.cpu.temperature}
                    value={formatMetricValue(cpu.temperatureC, "°C", 0)}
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

            <section className="min-w-0">
                <h3 className="mb-3 text-sm font-semibold">
                    {t.monitoring.cpu.loadAndProcesses}
                </h3>

                <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                    <Metric
                        label={t.monitoring.cpu.load1m}
                        value={formatMetricValue(load?.["1m"], "", 2)}
                    />

                    <Metric
                        label={t.monitoring.cpu.load5m}
                        value={formatMetricValue(load?.["5m"], "", 2)}
                    />

                    <Metric
                        label={t.monitoring.cpu.load15m}
                        value={formatMetricValue(load?.["15m"], "", 2)}
                    />

                    <Metric
                        label={t.monitoring.cpu.processes}
                        value={formatMetricValue(cpu.processes, "", 0)}
                    />

                    <Metric
                        label={t.monitoring.cpu.threads}
                        value={formatMetricValue(cpu.threads, "", 0)}
                    />

                    <Metric
                        label={t.monitoring.cpu.running}
                        value={formatMetricValue(cpu.running, "", 0)}
                    />

                    <Metric
                        label={t.monitoring.cpu.blocked}
                        value={formatMetricValue(cpu.blocked, "", 0)}
                    />
                </div>
            </section>

            {cores.length > 0 && (
                <section className="min-w-0">
                    <h3 className="mb-3 text-sm font-semibold">
                        {t.monitoring.cpu.perCoreUsage}
                    </h3>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {cores.map(core => (
                            <div
                                key={core.core}
                                className="min-w-0"
                            >
                                <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                                    <strong>
                                        {format(t.monitoring.cpu.coreTitle, {
                                            core: core.core,
                                        })}
                                    </strong>
                                    <span className="tabular-nums">
                                        {formatMetricValue(core.utilPercent, "%")}
                                    </span>
                                </div>

                                <ProgressBar
                                    value={Math.max(0, core.utilPercent ?? 0)}
                                    label={t.monitoring.cpu.usage}
                                    suffix={formatMetricValue(core.utilPercent, "%")}
                                />

                                <p className="mt-2 text-xs font-normal text-neutral-500 dark:text-zinc-400 tabular-nums">
                                    {formatMetricValue(core.freqMHz, " MHz", 0)}
                                    {core.maxFreqMHz != null
                                        ? ` / ${formatMetricValue(core.maxFreqMHz, " MHz", 0)}`
                                        : ""}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}