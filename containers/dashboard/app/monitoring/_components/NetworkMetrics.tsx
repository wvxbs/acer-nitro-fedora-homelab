
"use client";

import { useMemo } from "react";

import type { CardProps } from "@/types/layout";

import Card from "@/components/ui/Card";
import Chart from "@/components/ui/Chart";
import Metric from "@/components/metrics/Metric";
import { useNetworkMetrics } from "@/contexts/MetricsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatBytes } from "@/lib/format";

interface NetworkMetricsProps extends CardProps {
    hostId: string;
}

function formatBitrate(
    bytesPerSec: number | null | undefined,
): string {
    if (bytesPerSec == null || !Number.isFinite(bytesPerSec)) {
        return "—";
    }

    const bitsPerSec = bytesPerSec * 8;
    const units = ["bps", "Kbps", "Mbps", "Gbps", "Tbps"];

    let amount = bitsPerSec;
    let index = 0;

    while (amount >= 1000 && index < units.length - 1) {
        amount /= 1000;
        index++;
    }

    return `${amount.toFixed(1)} ${units[index]}`;
}

function formatLinkSpeed(
    speedMbps: number | null,
    unavailableLabel: string,
): string {
    if (speedMbps == null || !Number.isFinite(speedMbps)) {
        return unavailableLabel;
    }

    if (speedMbps >= 1000) {
        const speed = speedMbps / 1000;
        return `${speed.toFixed(speed % 1 === 0 ? 0 : 1)} Gbps`;
    }

    return `${speedMbps} Mbps`;
}

export default function NetworkMetrics({
    hostId,
    ...cardProps
}: NetworkMetricsProps) {
    const network = useNetworkMetrics(hostId);
    const { t } = useLanguage();

    const chartSeries = useMemo(
        () => [
            {
                id: "rx",
                label: t.monitoring.network.rx,
                value: network?.rxBytesPerSec,
                color: "var(--accent-500)",
            },
            {
                id: "tx",
                label: t.monitoring.network.tx,
                value: network?.txBytesPerSec,
                color: "var(--accent-700)",
            },
        ],
        [network, t.monitoring.network.rx, t.monitoring.network.tx],
    );

    if (!network) return null;

    const interfaceDetails = network.interfaceDetails ?? [];

    const basicContent = (
        <div className="grid min-w-0 grid-cols-2 gap-3 text-sm font-semibold tabular-nums">
            <Metric
                label={t.monitoring.network.rx}
                value={formatBitrate(network.rxBytesPerSec)}
            />

            <Metric
                label={t.monitoring.network.tx}
                value={formatBitrate(network.txBytesPerSec)}
            />
        </div>
    );

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
            <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                <Metric
                    label={t.monitoring.network.rx}
                    value={formatBitrate(network.rxBytesPerSec)}
                />

                <Metric
                    label={t.monitoring.network.tx}
                    value={formatBitrate(network.txBytesPerSec)}
                />

                <Metric
                    label={t.monitoring.network.totalRx}
                    value={formatBytes(network.rxTotalBytes)}
                />

                <Metric
                    label={t.monitoring.network.totalTx}
                    value={formatBytes(network.txTotalBytes)}
                />
            </div>

            <Chart
                series={chartSeries}
                formatValue={formatBitrate}
                maxPoints={60}
            />

            <section className="min-w-0">
                <h3 className="mb-3 text-sm font-semibold">
                    {t.monitoring.network.monitoredInterfaces}
                </h3>

                {interfaceDetails.length === 0 ? (
                    <p className="text-sm font-normal text-neutral-500">
                        {t.monitoring.network.noInterfaces}
                    </p>
                ) : (
                    <div className="flex flex-col gap-3">
                        {interfaceDetails.map((iface) => (
                            <div
                                key={iface.name}
                                className="flex items-center justify-between gap-3"
                            >
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">
                                        {iface.name}
                                    </p>

                                    <p className="text-xs text-neutral-500">
                                        {iface.type === "ethernet"
                                            ? t.monitoring.network.ethernet
                                            : t.monitoring.network.wifi}
                                        {iface.duplex
                                            ? ` · ${
                                                iface.duplex === "full"
                                                    ? t.monitoring.network.fullDuplex
                                                    : t.monitoring.network.halfDuplex
                                            }`
                                            : ""}
                                    </p>
                                </div>

                                <div className="shrink-0 text-right">
                                    <p className="text-sm font-semibold tabular-nums">
                                        {formatLinkSpeed(
                                            iface.speedMbps,
                                            t.common.unavailable,
                                        )}
                                    </p>

                                    <p className="text-xs text-neutral-500">
                                        {t.monitoring.network.linkSpeed}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? `network-${hostId}`}
            title={t.monitoring.network.title}
            subtitle={t.monitoring.network.subtitle}
            basicContent={basicContent}
            expandedContent={expandedContent}
        >
            <div className="flex min-w-0 flex-col gap-5">
                <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                    <Metric
                        label={t.monitoring.network.rx}
                        value={formatBitrate(network.rxBytesPerSec)}
                    />

                    <Metric
                        label={t.monitoring.network.tx}
                        value={formatBitrate(network.txBytesPerSec)}
                    />

                    <Metric
                        label={t.monitoring.network.totalRx}
                        value={formatBytes(network.rxTotalBytes)}
                    />

                    <Metric
                        label={t.monitoring.network.totalTx}
                        value={formatBytes(network.txTotalBytes)}
                    />
                </div>
            </div>
        </Card>
    );
}