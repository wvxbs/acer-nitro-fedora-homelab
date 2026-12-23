"use client";

import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDashboardConfig } from "@/contexts/DashboardConfigContext";
import type { CardProps } from "@/types/layout";

export default function FileDrop({ id = "file-drop", ...cardProps }: CardProps) {
    const { t } = useLanguage();
    const config = useDashboardConfig();
    const smb = config?.samba;

    if (!smb?.url) return null;

    return (
        <Card
            {...cardProps}
            id={id}
            title={t.fileDrop.title}
            canHide
            canMinimize={false}
            canExpand={false}
        >
            <div className="mb-6">
                <p className="mb-2 text-sm font-medium text-black dark:text-white">
                    {t.fileDrop.shareAddress}
                </p>

                <code className="
                    select-text block break-all rounded-xl p-3
                    text-sm text-neutral-900 dark:text-white
                ">
                    {smb.url}
                </code>

                <p className="mt-2 text-xs text-neutral-600 dark:text-zinc-400">
                    {t.fileDrop.windowsLabel}: {smb.windowsPath}
                </p>

                <div className="mt-4">
                    <Button href={smb.url} variant="outline">
                        {t.fileDrop.openShare}
                    </Button>
                </div>
            </div>
        </Card>
    );
}
