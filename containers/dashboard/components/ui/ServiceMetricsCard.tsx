"use client";

import Card from "@/components/ui/Card";
import Metric from "@/components/metrics/Metric";
import Pill from "@/components/ui/Pill";
import { useLanguage } from "@/contexts/LanguageContext";
import type { ServiceMetrics } from "@/types/layout";

export default function ServiceMetricsCard({ metric }: { metric: ServiceMetrics }) {
    const { t } = useLanguage();
    const categorical = metric.points.filter(point => typeof point.value === "string");
    const numeric = metric.points.filter(point => typeof point.value === "number");
    const pills = categorical.length > 0 ? categorical : metric.points.slice(0, 2);
    const detailMetrics = categorical.length > 0 ? numeric : numeric.slice(2);

    return (
        <Card
            id={`service-metrics-${metric.id}`}
            title={metric.name}
            desc={t.monitoring.serviceMetrics.title}
            canHide
            canExpand={false}
            basicContent={(
                <div className="flex flex-wrap gap-2">
                    {pills.map(point => (
                        <Pill key={point.label} variant="accent">
                            {point.label}: {point.value}
                        </Pill>
                    ))}
                </div>
            )}
        >
            <div className="flex flex-col gap-4">
                {pills.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {pills.map(point => (
                            <Pill key={point.label} variant="accent">
                                {point.label}: {point.value}
                            </Pill>
                        ))}
                    </div>
                )}
                {detailMetrics.length > 0 && (
                    <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                        {detailMetrics.map(point => (
                            <Metric key={point.label} label={point.label} value={String(point.value)} />
                        ))}
                    </div>
                )}
            </div>
        </Card>
    );
}
