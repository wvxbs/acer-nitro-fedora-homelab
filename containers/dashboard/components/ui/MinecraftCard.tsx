"use client";

import Card from "@/components/ui/Card";
import Metric from "@/components/metrics/Metric";
import Pill from "@/components/ui/Pill";
import { useLanguage } from "@/contexts/LanguageContext";
import type { MinecraftMetrics } from "@/types/layout";

export default function MinecraftCard({ metrics }: { metrics: MinecraftMetrics | null }) {
    const { t } = useLanguage();
    const playerCount = `${metrics?.playersOnline ?? "—"} / ${metrics?.maxPlayers ?? "—"}`;
    const playerNames = metrics?.playerNames ?? [];

    return (
        <Card
            id="minecraft-java"
            title={t.minecraft.title}
            desc={t.minecraft.description}
            canHide
            canExpand={false}
            basicContent={(
                <div className="flex flex-wrap gap-2">
                    <Pill variant="accent">{t.minecraft.players}: {playerCount}</Pill>
                    <Pill variant="neutral">{t.minecraft.tps}: {metrics?.tps ?? "—"}</Pill>
                </div>
            )}
        >
            <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                    <Pill variant="accent">{t.minecraft.players}: {playerCount}</Pill>
                    <Pill variant="neutral">{t.minecraft.tps}: {metrics?.tps ?? "—"}</Pill>
                </div>
                <div className="grid grid-cols-2 gap-4 text-base font-semibold tabular-nums">
                    <Metric label={t.minecraft.players} value={playerCount} />
                    <Metric label={t.minecraft.tps} value={metrics?.tps?.toFixed(2) ?? "—"} />
                </div>
                {playerNames.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {playerNames.map(player => <Pill key={player} variant="neutral">{player}</Pill>)}
                    </div>
                )}
            </div>
        </Card>
    );
}
