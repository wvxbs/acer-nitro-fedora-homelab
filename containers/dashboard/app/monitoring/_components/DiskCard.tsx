"use client";

import Card from "@/components/ui/Card";
import Metric from "@/components/metrics/Metric";
import type { DiskCardProps } from "@/types/metrics";
import { useDiskMetrics } from "@/contexts/MetricsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import Pill from "@/components/ui/Pill";
import { formatBytes, formatMetricValue } from "@/lib/format";

export default function DiskCard({
    hostId,
    name,
    ...cardProps
}: DiskCardProps) {
    const disk = useDiskMetrics(hostId, name);
    const { t, format } = useLanguage();

    if (!disk) return null;

    const io = disk.io;
    const smart = disk.smart;

    const isNvme =
        disk.type.toLowerCase().includes("nvme") ||
        disk.name.startsWith("nvme");

    const isHdd = disk.rotational === true;
    const temperature = smart.temperatureC;

    // Agrega o espaço utilizado nas partições identificadas.
    const filesystemUsage = disk.filesystems.reduce(
        (acc, fs) => {
            if (
                Number.isFinite(fs.usedBytes) &&
                Number.isFinite(fs.totalBytes) &&
                fs.usedBytes >= 0 &&
                fs.totalBytes > 0
            ) {
                acc.used += fs.usedBytes;
                acc.total += fs.totalBytes;
            }

            return acc;
        },
        { used: 0, total: 0 }
    );

    const storagePercent =
        filesystemUsage.total > 0
            ? (filesystemUsage.used / filesystemUsage.total) * 100
            : null;

    // Diagnósticos e alertas.
    const alerts: {
        message: string;
        variant: "warning" | "danger" | "neutral";
    }[] = [];

    if (smart.health === false) {
        alerts.push({
            message: t.monitoring.disk.alerts.smartFail,
            variant: "danger",
        });
    }

    if ((smart.criticalWarning ?? 0) > 0) {
        alerts.push({
            message: t.monitoring.disk.alerts.nvmeCritical,
            variant: "danger",
        });
    }

    if ((smart.pendingSectors ?? 0) > 0) {
        alerts.push({
            message: format(t.monitoring.disk.alerts.pendingSectors, {
                count: smart.pendingSectors ?? 0,
            }),
            variant: "warning",
        });
    }

    if ((smart.uncorrectableSectors ?? 0) > 0) {
        alerts.push({
            message: format(t.monitoring.disk.alerts.uncorrectableSectors, {
                count: smart.uncorrectableSectors ?? 0,
            }),
            variant: "danger",
        });
    }

    if (
        temperature != null &&
        temperature >= (isHdd ? 50 : 70)
    ) {
        alerts.push({
            message: t.monitoring.disk.alerts.highTemp,
            variant: "warning",
        });
    }

    if (smart.state === "standby") {
        alerts.push({
            message: t.monitoring.disk.alerts.smartStandby,
            variant: "neutral",
        });
    }

    const basicContent = (
        <div className="grid min-w-0 grid-cols-2 gap-3 text-sm font-semibold tabular-nums">
            <Metric
                label={t.monitoring.disk.usedSpace}
                value={formatMetricValue(storagePercent, "%", 0)}
            />

            <Metric
                label={t.monitoring.disk.diskUsage}
                value={formatMetricValue(io.utilPercent, "%")}
            />
        </div>
    );

    // MÉTRICAS OPERACIONAIS

    const operationalMetrics = (
        <>
            <Metric
                label={t.monitoring.disk.capacity}
                value={formatBytes(disk.sizeBytes)}
            />

            <Metric
                label={t.monitoring.disk.temperature}
                value={formatMetricValue(temperature, "°C", 0)}
            />

            <Metric
                label={t.monitoring.disk.read}
                value={
                    io.readBytesPerSec == null
                        ? "—"
                        : `${formatBytes(io.readBytesPerSec)}/s`
                }
            />

            <Metric
                label={t.monitoring.disk.write}
                value={
                    io.writeBytesPerSec == null
                        ? "—"
                        : `${formatBytes(io.writeBytesPerSec)}/s`
                }
            />

            <Metric
                label={t.monitoring.disk.diskUsage}
                value={formatMetricValue(io.utilPercent, "%")}
            />

            <Metric
                label={t.monitoring.disk.smartState}
                value={
                    smart.state === "ready"
                        ? smart.health === false
                            ? t.monitoring.disk.smartFailed
                            : t.monitoring.disk.smartAvailable
                        : smart.state === "standby"
                            ? t.monitoring.disk.smartStandby
                            : smart.state === "unsupported"
                                ? t.monitoring.disk.smartUnsupported
                                : t.monitoring.disk.smartUnavailable
                }
            />
        </>
    );

    // VISUALIZAÇÃO PADRÃO

    const normalContent = (
        <div className="
            grid min-w-0 grid-cols-2
            gap-x-4 gap-y-4
            text-base font-semibold tabular-nums
        ">
            {operationalMetrics}
        </div>
    );

    // DIAGNÓSTICO SMART

    const smartDiagnostics = (
        <section className="
            min-w-0 pt-4
            dark:border-zinc-700
        ">
            <h3 className="mb-3 text-sm font-semibold">
                {t.monitoring.disk.smartDiagnostics}
            </h3>

            <div className="
                grid min-w-0 grid-cols-2
                gap-x-4 gap-y-4 text-base
                lg:grid-cols-3
            ">
                <Metric
                    label={t.monitoring.disk.powerOnHours}
                    value={formatMetricValue(smart.powerOnHours, " h", 0)}
                />

                {isNvme ? (
                    <>
                        <Metric
                            label={t.monitoring.disk.estimatedWear}
                            value={formatMetricValue(smart.percentageUsed, "%", 0)}
                        />

                        <Metric
                            label={t.monitoring.disk.availableSpare}
                            value={formatMetricValue(smart.availableSparePercent, "%", 0)}
                        />

                        <Metric
                            label={t.monitoring.disk.criticalWarning}
                            value={formatMetricValue(smart.criticalWarning, "", 0)}
                        />

                        <Metric
                            label={t.monitoring.disk.dataWritten}
                            value={formatBytes(
                                smart.dataUnitsWritten == null
                                    ? null
                                    : smart.dataUnitsWritten * 512000
                            )}
                        />

                        <Metric
                            label={t.monitoring.disk.dataRead}
                            value={formatBytes(
                                smart.dataUnitsRead == null
                                    ? null
                                    : smart.dataUnitsRead * 512000
                            )}
                        />
                    </>
                ) : (
                    <>
                        <Metric
                            label={t.monitoring.disk.reallocatedSectors}
                            value={formatMetricValue(smart.reallocatedSectors, "", 0)}
                        />

                        <Metric
                            label={t.monitoring.disk.pendingSectors}
                            value={formatMetricValue(smart.pendingSectors, "", 0)}
                        />

                        <Metric
                            label={t.monitoring.disk.uncorrectableSectors}
                            value={formatMetricValue(smart.uncorrectableSectors, "", 0)}
                        />

                        {!isHdd && (
                            <Metric
                                label={t.monitoring.disk.estimatedWear}
                                value={formatMetricValue(smart.percentageUsed, "%", 0)}
                            />
                        )}
                    </>
                )}
            </div>
        </section>
    );

    // DIAGNÓSTICO DE I/O

    const ioDiagnostics = (
        <section className="
            min-w-0 pt-4
            dark:border-zinc-700
        ">
            <h3 className="mb-3 text-sm font-semibold">
                {t.monitoring.disk.ioActivity}
            </h3>

            <div className="
                grid min-w-0 grid-cols-2
                gap-x-4 gap-y-4 text-base
                lg:grid-cols-3
            ">
                <Metric
                    label={t.monitoring.disk.read}
                    value={formatMetricValue(io.readIOPS, " IOPS", 0)}
                />

                <Metric
                    label={t.monitoring.disk.write}
                    value={formatMetricValue(io.writeIOPS, " IOPS", 0)}
                />

                <Metric
                    label={t.monitoring.disk.diskUsage}
                    value={formatMetricValue(io.utilPercent, "%")}
                />

                <Metric
                    label={t.monitoring.disk.totalRead}
                    value={formatBytes(io.totalReadBytes)}
                />

                <Metric
                    label={t.monitoring.disk.totalWritten}
                    value={formatBytes(io.totalWriteBytes)}
                />
            </div>
        </section>
    );

    // PARTIÇÕES

    const partitions = (
        <section className="
            min-w-0 pt-4
            dark:border-zinc-700
        ">
            <h3 className="mb-3 text-sm font-semibold">
                {format(t.monitoring.disk.partitionsTitle, {
                    count: disk.filesystems.length,
                })}
            </h3>

            {disk.filesystems.length === 0 ? (
                <p className="text-sm font-normal text-neutral-500">
                    {t.monitoring.disk.noPartitions}
                </p>
            ) : (
                <div className="
                    grid min-w-0 grid-cols-1 gap-3
                    md:grid-cols-2
                    xl:grid-cols-3
                ">
                    {disk.filesystems.map(fs => (
                        <div
                            key={`${fs.partition}:${fs.mountpoint}`}
                            className="
                                min-w-0 rounded-lg
                                p-3 text-sm
                            "
                        >
                            <div className="flex min-w-0 flex-wrap justify-between gap-2">
                                <strong className="break-all">
                                    {fs.partition}
                                </strong>

                                <span className="text-xs font-normal text-neutral-500">
                                    {fs.filesystem || t.monitoring.disk.unknownFilesystem}
                                </span>
                            </div>

                            <div className="mt-3 grid grid-cols-2 gap-3">
                                <Metric
                                    label={t.monitoring.disk.mountpoint}
                                    value={fs.mountpoint || "—"}
                                />

                                <Metric
                                    label={t.monitoring.disk.occupancy}
                                    value={formatMetricValue(fs.percent, "%")}
                                />

                                <Metric
                                    label={t.monitoring.disk.used}
                                    value={formatBytes(fs.usedBytes)}
                                />

                                <Metric
                                    label={t.monitoring.disk.free}
                                    value={formatBytes(fs.freeBytes)}
                                />

                                <Metric
                                    label={t.monitoring.disk.total}
                                    value={formatBytes(fs.totalBytes)}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );

    // VISUALIZAÇÃO EXPANDIDA

    const expandedContent = (
        <div className="flex min-w-0 flex-col gap-5">
            <div className="
                grid min-w-0 grid-cols-2
                gap-x-4 gap-y-4
                text-base font-semibold tabular-nums
                lg:grid-cols-3
            ">
                {operationalMetrics}

                {alerts.length > 0 && (
                    <div className="col-span-full flex flex-wrap gap-2">
                        {alerts.map(alert => (
                            <Pill
                                key={alert.message}
                                variant={alert.variant}
                            >
                                {alert.message}
                            </Pill>
                        ))}
                    </div>
                )}
            </div>

            {smartDiagnostics}
            {ioDiagnostics}
            {partitions}
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? `disk-${hostId}-${disk.name}`}
            title={disk.name.toUpperCase()}
            subtitle={`${disk.model || disk.type} · ${disk.type}`}
            basicContent={basicContent}
            expandedContent={expandedContent}
            expandedClassName="sm:col-span-2"
        >
            {normalContent}
        </Card>
    );
}
