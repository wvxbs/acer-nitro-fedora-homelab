"use client";

import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";
import type { ServiceMetrics } from "@/types/layout";

export default function ServiceMetricsCard({ metric }: { metric: ServiceMetrics }) {
    return (
        <Card
            id={`service-metrics-${metric.id}`}
            title={metric.name}
            desc="Métricas do serviço"
            canHide
            canMinimize={false}
            canExpand={false}
            basicContent={(
                <div className="flex items-center justify-between gap-3">
                    <Pill variant="neutral">{metric.source}</Pill>
                    <span className="text-sm font-semibold tabular-nums">{metric.points[0]?.value ?? "—"}</span>
                </div>
            )}
        >
            <div className="flex flex-col gap-4">
                <Pill variant="neutral">
                    {metric.source === "public" ? "API pública" : "Token configurado"}
                </Pill>
                <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                    {metric.points.map(point => (
                        <div key={point.label} className="min-w-0">
                            <div className="text-xs font-medium text-neutral-500 dark:text-zinc-400">{point.label}</div>
                            <div className="truncate">{point.value}</div>
                        </div>
                    ))}
                </div>
            </div>
        </Card>
    );
}
