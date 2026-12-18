
"use client";

import Card from "@/components/ui/Card";
import type { VolumeCardProps } from "@/types/layout";
import ProgressBar from "@/components/ui/ProgressBar";
import { useTimeMachineMetrics } from "@/contexts/MetricsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import Pill from "@/components/ui/Pill";
import { formatBytes } from "@/lib/format";

const ACTIVITY_THRESHOLD = 64 * 1024;

interface BackupCardProps extends VolumeCardProps {
    hostId: string;
    volumeId: string;
}

function formatRate(bytes: number | null | undefined): string {
    return bytes == null ? "—" : `${formatBytes(bytes)}/s`;
}

function formatPercent(percent: number | null | undefined): string {
    return percent == null ? "—" : `${percent.toFixed(1)}%`;
}

export default function BackupCard({
    hostId,
    volumeId,
    id,
    name,
    description,
    disk,
    filesystem,
    ...cardProps
}: BackupCardProps) {
    const tm = useTimeMachineMetrics(hostId, volumeId);
    const { t, format } = useLanguage();
    const io = disk?.io;

    const read = io?.readBytesPerSec;
    const write = io?.writeBytesPerSec;

    const hasIO = read != null && write != null;

    const isActive =
        hasIO && (read > ACTIVITY_THRESHOLD || write > ACTIVITY_THRESHOLD);

    const percent = filesystem?.percent ?? null;
    const capacityAvailable = filesystem != null;

    const status = isActive
        ? t.monitoring.timeMachine.active
        : hasIO
            ? t.monitoring.timeMachine.idle
            : t.monitoring.timeMachine.waiting;

    const sessionBytes = isActive
        ? (tm?.activeSessionBytes ?? null)
        : (tm?.lastSessionBytes ?? null);

    const formatLastSync = (epochSec: number | null | undefined): string => {
        if (epochSec == null || !Number.isFinite(epochSec)) return "—";

        const date = new Date(epochSec * 1000);
        const now = new Date();

        const hh = String(date.getHours()).padStart(2, "0");
        const mm = String(date.getMinutes()).padStart(2, "0");
        const time = `${hh}:${mm}`;

        const isSameDay =
            date.getFullYear() === now.getFullYear() &&
            date.getMonth() === now.getMonth() &&
            date.getDate() === now.getDate();

        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);

        const isYesterday =
            date.getFullYear() === yesterday.getFullYear() &&
            date.getMonth() === yesterday.getMonth() &&
            date.getDate() === yesterday.getDate();

        if (isSameDay) {
            return format(t.monitoring.timeMachine.todayAt, { time });
        }

        if (isYesterday) {
            return format(t.monitoring.timeMachine.yesterdayAt, { time });
        }

        const dd = String(date.getDate()).padStart(2, "0");
        const mo = String(date.getMonth() + 1).padStart(2, "0");

        return format(t.monitoring.timeMachine.dateAt, {
            date: `${dd}/${mo}`,
            time,
        });
    };

    const syncSummary =
        tm?.lastSyncAt != null
            ? `${formatLastSync(tm.lastSyncAt)}${
                  sessionBytes && sessionBytes > 0
                      ? ` · ${formatBytes(sessionBytes)} ${
                            isActive
                                ? t.monitoring.timeMachine.writtenDuringActive
                                : t.monitoring.timeMachine.writtenLastSync
                        }`
                      : ""
              }`
            : t.monitoring.timeMachine.noSyncRecord;

    const capacityContent = (
        <div className="flex flex-col gap-2">
            <div className="flex items-baseline gap-1">
                <span className="text-3xl font-semibold tracking-tight tabular-nums text-black dark:text-white">
                    {capacityAvailable
                        ? formatBytes(filesystem.usedBytes)
                        : "—"}
                </span>

                <span className="text-sm text-gray-500 dark:text-zinc-400">
                    / {formatBytes(filesystem?.totalBytes)}
                </span>
            </div>

            <ProgressBar
                value={Math.min(100, Math.max(0, percent ?? 0))}
                suffix={formatPercent(percent)}
            />

            <div className="flex justify-between gap-2 text-xs text-gray-500 dark:text-zinc-400">
                <span>
                    {capacityAvailable
                        ? format(t.monitoring.timeMachine.availableSpace, {
                              amount: formatBytes(filesystem.freeBytes),
                          })
                        : t.monitoring.timeMachine.availableSpaceUnknown}
                </span>

                <span>
                    {disk?.name
                        ? `${disk.name.toUpperCase()}${filesystem ? ` (${filesystem.mountpoint})` : ""}`
                        : t.monitoring.timeMachine.diskNotDetected}
                </span>
            </div>
        </div>
    );

    const activityContent = (
        <div className="flex flex-wrap gap-2">
            <Pill
                variant={
                    isActive
                        ? "accent"
                        : hasIO
                            ? "neutral"
                            : "warning"
                }
            >
                {status}
            </Pill>
        </div>
    );

    const expandedContent = (
        <div className="flex flex-col gap-7">
            {capacityContent}

            <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">
                    {t.monitoring.timeMachine.lastSync}
                </h3>

                <p className="text-sm text-gray-500 dark:text-zinc-400">
                    {syncSummary}
                </p>

                {tm?.bundleName && (
                    <div className="flex flex-col gap-1">
                        <span className="text-xs text-gray-500 dark:text-zinc-400">
                            {t.monitoring.timeMachine.sparsebundle}
                        </span>

                        <span
                            className="break-all text-sm font-medium"
                            title={tm.bundleName}
                        >
                            {tm.bundleName}
                        </span>

                        {tm.bandsCount != null && (
                            <span className="text-xs text-gray-500 dark:text-zinc-400">
                                {format(t.monitoring.timeMachine.bandsCount, {
                                    count: tm.bandsCount,
                                })}
                            </span>
                        )}
                    </div>
                )}
            </section>

            <section className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">
                    {t.monitoring.timeMachine.diskActivity}
                </h3>

                <div className="grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                        <span className="text-xs text-gray-500 dark:text-zinc-400">
                            <span className="text-[var(--accent-700)]">↓</span>{" "}
                            {t.monitoring.timeMachine.read}
                        </span>

                        <span className="text-xl font-semibold tabular-nums text-black dark:text-white">
                            {formatRate(read)}
                        </span>

                        <span className="text-xs text-gray-500 dark:text-zinc-400">
                            {io?.readIOPS?.toFixed(0) ?? "—"} IOPS
                        </span>
                    </div>

                    <div className="flex flex-col gap-1">
                        <span className="text-xs text-gray-500 dark:text-zinc-400">
                            <span className="text-[var(--accent-500)]">↑</span>{" "}
                            {t.monitoring.timeMachine.write}
                        </span>

                        <span className="text-xl font-semibold tabular-nums text-black dark:text-white">
                            {formatRate(write)}
                        </span>

                        <span className="text-xs text-gray-500 dark:text-zinc-400">
                            {io?.writeIOPS?.toFixed(0) ?? "—"} IOPS
                        </span>
                    </div>
                </div>
            </section>

            {!disk && (
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                    {t.monitoring.timeMachine.waitingCollector}
                </p>
            )}
        </div>
    );

    return (
        <Card
            {...cardProps}
            id={id ?? `backup-${hostId}`}
            title={name}
            desc={description}
            basicContent={
                <div className="flex flex-col gap-1">
                    <div className="flex items-baseline gap-1">
                        <span className="text-md font-semibold tracking-tight tabular-nums text-black dark:text-white">
                            {capacityAvailable
                                ? formatBytes(filesystem.usedBytes)
                                : "—"}
                        </span>

                        <span className="text-sm text-gray-500 dark:text-zinc-400">
                            / {formatBytes(filesystem?.totalBytes)}
                        </span>
                    </div>

                    <span className="text-xs text-gray-500 dark:text-zinc-400">
                        {format(t.monitoring.timeMachine.usedPercent, {
                            percent: formatPercent(percent),
                        })}
                    </span>
                </div>
            }
            expandedContent={expandedContent}
        >
            <div className="flex flex-col gap-6">
                {activityContent}
                {capacityContent}
            </div>
        </Card>
    );
}