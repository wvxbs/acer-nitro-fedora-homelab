"use client";

import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { useLanguage } from "@/contexts/LanguageContext";
import type { CardProps, StorageLink } from "@/types/layout";
import Pill from "@/components/ui/Pill";

export default function StorageCard({
    link,
    ...cardProps
}: CardProps & { link: StorageLink }) {
    const { t } = useLanguage();

    return (
        <Card
            {...cardProps}
            id={cardProps.id ?? `storage-${link.id}`}
            title={link.name}
            desc={link.description ?? t.storage.description}
            canHide
            canMinimize={false}
            canExpand={false}
        >
            <div className="flex flex-col gap-5">
                <div className="flex items-baseline justify-between gap-3">
                    <div className="flex flex-wrap gap-2 select-none">
                        <Pill variant="accent">Bonjour: {link.bonjour}</Pill>
                        <Pill variant="neutral">SMB</Pill>
                    </div>
                    <Button href={link.url} variant="outline">
                        {t.storage.open}
                    </Button>
                </div>
                <code className="select-text break-all rounded-xl p-3 text-sm text-neutral-900 dark:text-white">
                    {link.url}
                </code>
            </div>
        </Card>
    );
}
