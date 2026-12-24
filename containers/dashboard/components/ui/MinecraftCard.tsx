"use client";

import Card from "@/components/ui/Card";
import Metric from "@/components/metrics/Metric";
import Pill from "@/components/ui/Pill";
import ProgressBar from "@/components/ui/ProgressBar";
import { useLanguage } from "@/contexts/LanguageContext";
import type { MinecraftMetrics } from "@/types/layout";
import { formatBytes, formatMetricValue } from "@/lib/format";

export default function MinecraftCard({ metrics }: { metrics: MinecraftMetrics | null }) {
    const { t } = useLanguage();
    const memoryPercent = metrics?.memoryUsageBytes != null && metrics.memoryLimitBytes
        ? metrics.memoryUsageBytes / metrics.memoryLimitBytes * 100
        : null;
    const state = metrics?.state ?? "not-found";
    const variant = state === "running" ? "success" : state === "starting" ? "warning" : "neutral";

    return (
        <Card
            id="minecraft-java"
            title={t.minecraft.title}
            desc={t.minecraft.description}
            canHide
            basicContent={(
                <div className="flex items-center justify-between gap-3">
                    <Pill variant={variant}>{state}</Pill>
                    <span className="text-sm font-semibold tabular-nums">
                        {formatMetricValue(metrics?.cpuPercent, "%")}
                    </span>
                </div>
            )}
        >
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                    <Pill variant={variant}>{state}</Pill>
                    <span className="text-xs text-neutral-500 dark:text-zinc-400">
                        {metrics?.status ?? t.minecraft.notFound}
                    </span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                    <Metric label={t.minecraft.cpu} value={formatMetricValue(metrics?.cpuPercent, "%")} />
                    <Metric
                        label={t.minecraft.players}
                        value={`${metrics?.playersOnline ?? "—"} / ${metrics?.maxPlayers ?? "—"}`}
                    />
                    <Metric label={t.minecraft.tps} value={formatMetricValue(metrics?.tps)} />
                    <Metric
                        label={t.minecraft.memory}
                        value={`${formatBytes(metrics?.memoryUsageBytes)} / ${formatBytes(metrics?.memoryLimitBytes)}`}
                    >
                        <ProgressBar
                            value={memoryPercent}
                            label={t.minecraft.memory}
                            suffix={formatMetricValue(memoryPercent, "%")}
                        />
                    </Metric>
                </div>
            </div>
        </Card>
    );
}
