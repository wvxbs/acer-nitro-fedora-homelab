"use client";

import Card from "@/components/ui/Card";
import { useLanguage } from "@/contexts/LanguageContext";
import type { LinkCardProps } from "@/types/layout";
import Pill from "./Pill";

export default function LinkCard({
    id,
    title,
    url,
    tags = [],
    desc,
    ...cardProps
}: LinkCardProps) {
    const { t } = useLanguage();
    const serviceDescriptions = t.services as Record<string, string>;
    const resolvedDesc = (id && serviceDescriptions[id]) || desc;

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
                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    draggable={false}
                    className="
                        break-all text-sm
                        text-[var(--accent-700)]
                        underline
                        dark:text-[var(--accent-500)]
                    "
                >
                    {url}
                </a>
            }
        >
            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                draggable={false}
                className="
                    break-all text-sm
                    text-neutral-900
                    underline decoration-transparent
                    transition-colors duration-200
                    hover:decoration-current
                    dark:text-white
                "
            >
                {url}
            </a>

            {tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                    {tags.map(tag => (
                        <Pill key={tag}>
                            #{tag}
                        </Pill>
                    ))}
                </div>
            )}
        </Card>
    );
}
