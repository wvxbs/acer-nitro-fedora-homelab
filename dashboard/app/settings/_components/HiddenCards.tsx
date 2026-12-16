"use client";

import { useDashboardCards } from "@/contexts/CardsContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function HiddenCards() {
    const {
        hidden,
        restoreCard,
        restoreAllCards,
    } = useDashboardCards();
    const { t, format } = useLanguage();

    const labels = t.settings.hiddenCards.labels as Record<string, string>;

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h3 className="text-sm font-semibold">
                        {t.settings.hiddenCards.title}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-zinc-400">
                        {format(
                            hidden.length === 1
                                ? t.settings.hiddenCards.countSingular
                                : t.settings.hiddenCards.countPlural,
                            { count: hidden.length },
                        )}
                    </p>
                </div>

                {hidden.length > 0 && (
                    <button
                        type="button"
                        onClick={restoreAllCards}
                        className="text-sm text-[var(--accent-600)] hover:underline"
                    >
                        {t.settings.hiddenCards.restoreAll}
                    </button>
                )}
            </div>

            {hidden.length === 0 ? (
                <p className="rounded-lg p-3 text-sm text-neutral-500 dark:text-zinc-400">
                    {t.settings.hiddenCards.none}
                </p>
            ) : (
                <div className="space-y-2">
                    {hidden.map(id => (
                        <div
                            key={id}
                            className="
                                flex items-center justify-between gap-4
                                rounded-lg border border-neutral-100
                                p-3 dark:border-zinc-100
                            "
                        >
                            <span className="text-sm">
                                {labels[id] ?? id}
                            </span>

                            <button
                                type="button"
                                onClick={() => restoreCard(id)}
                                className="text-sm text-[var(--accent-600)] hover:underline"
                            >
                                {t.settings.hiddenCards.restore}
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
