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
            <div className="flex min-w-0 flex-col gap-3">
                <code className="select-text block min-w-0 break-all rounded-xl p-3 text-sm text-neutral-900 dark:text-white">
                    {link.url}
                </code>
                <div className="select-none flex flex-wrap gap-2">
                    <Pill variant="accent">Bonjour: {link.bonjour}</Pill>
                    <Pill variant="neutral">SMB</Pill>
                </div>
                <Button href={link.url} variant="outline" className="w-full sm:w-auto">
                    {t.storage.open}
                </Button>
            </div>
        </Card>
    );
}
