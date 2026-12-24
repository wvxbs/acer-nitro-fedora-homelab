"use client";

import Card from "@/components/ui/Card";
import { useLanguage } from "@/contexts/LanguageContext";
import type { LinkCardProps } from "@/types/layout";
import Pill from "./Pill";
import Button from "@/components/ui/Button";

export default function LinkCard({
    id,
    title,
    url,
    tags = [],
    desc,
    health,
    ...cardProps
}: LinkCardProps) {
    const { t } = useLanguage();
    const serviceDescriptions = t.services as Record<string, string>;
    const resolvedDesc = (id && serviceDescriptions[id]) || desc;
    const resolvedUrl = url ?? "—";
    const protocol = url?.split(":", 1)[0]?.toUpperCase() ?? "LINK";

    const urlBlock = (
        <code className="
            select-text block min-w-0 break-all rounded-xl p-3
            text-sm text-neutral-900 dark:text-white
        ">
            {resolvedUrl}
        </code>
    );

    const healthVariant = health?.health === "unhealthy"
        ? "danger"
        : health?.state === "running"
            ? "success"
            : health?.state === "starting"
                ? "warning"
                : health
                    ? "danger"
                    : "neutral";
    const healthLabel = health?.health === "unhealthy"
        ? "unhealthy"
        : health?.state ?? t.health.unavailable;

    const tagsBlock = tags.length > 0 ? (
        <div className="select-none flex flex-wrap gap-2">
            <Pill variant="accent">{protocol}</Pill>
            <Pill variant={healthVariant}>{healthLabel}</Pill>
            {tags.map(tag => (
                <Pill key={tag} variant="neutral">
                    #{tag}
                </Pill>
            ))}
        </div>
    ) : (
        <div className="select-none">
            <Pill variant="accent">{protocol}</Pill>
            <Pill variant={healthVariant}>{healthLabel}</Pill>
        </div>
    );

    const openButton = url ? (
        <Button href={url} variant="outline">
            {t.services.open}
        </Button>
    ) : null;

    return (
        <Card
            {...cardProps}
            id={id}
            title={title}
            desc={resolvedDesc}
            canHide
            canMinimize={false}
            canExpand={false}
            basicContent={
                <div className="flex min-w-0 flex-col gap-3">
                    {urlBlock}
                    <div className="flex items-center justify-between gap-3">
                        {tagsBlock}
                        {openButton}
                    </div>
                </div>
            }
        >
            <div className="flex flex-col gap-4">
                {urlBlock}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {tagsBlock}
                    {openButton}
                </div>
            </div>
        </Card>
    );
}
