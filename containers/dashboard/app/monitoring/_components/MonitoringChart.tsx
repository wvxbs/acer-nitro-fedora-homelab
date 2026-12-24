"use client";

import Chart from "@/components/ui/Chart";
import { useMetricHistory } from "@/contexts/MetricsContext";
import type { ChartProps } from "@/types/metrics";

interface MonitoringChartProps extends Omit<ChartProps, "history"> {
    historyKey: string;
}

export default function MonitoringChart({ historyKey, ...chartProps }: MonitoringChartProps) {
    const history = useMetricHistory(historyKey);

    return <Chart {...chartProps} history={history} />;
}
