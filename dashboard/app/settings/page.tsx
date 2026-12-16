"use client";

import { useSyncExternalStore } from "react";

import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";

import { useAppTheme } from "@/contexts/ThemeContext";
import { useDashboardCards } from "@/contexts/CardsContext";
import { useLanguage } from "@/contexts/LanguageContext";

import {
    accentColors,
    AccentColor,
} from "@/app/settings/config/colors";

import CardContainer from "@/components/layout/CardContainer";
import ColorContainer from "@/app/settings/_components/ColorContainer";
import HiddenCards from "@/app/settings/_components/HiddenCards";

const emptySubscribe = () => () => {};

export default function Settings() {
    const {
        accentColor,
        setAccentColor,
        theme,
        setTheme,
    } = useAppTheme();

    const {
        resetCardOrder,
        resetCardSizes,
        resetCardViews,
        resetAllCardSettings,
    } = useDashboardCards();

    const { preference, setLanguage, t, format } = useLanguage();

    const mounted = useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false,
    );

    const modes = [
        { value: "light", label: t.settings.displayMode.light },
        { value: "dark", label: t.settings.displayMode.dark },
        { value: "system", label: t.settings.displayMode.system },
    ] as const;

    const languages = [
        { value: "pt", label: t.settings.language.pt },
        { value: "en", label: t.settings.language.en },
        { value: "system", label: t.settings.language.system },
    ] as const;

    const defaultAccentColor =
        (Object.keys(accentColors) as AccentColor[])[0];

    const resetActions = [
        {
            label: t.settings.resets.order,
            actionLabel: t.settings.resets.reset,
            onClick: resetCardOrder,
        },
        {
            label: t.settings.resets.sizes,
            actionLabel: t.settings.resets.reset,
            onClick: resetCardSizes,
        },
        {
            label: t.settings.resets.views,
            actionLabel: t.settings.resets.restore,
            onClick: resetCardViews,
        },
        {
            label: t.settings.resets.accent,
            actionLabel: t.settings.resets.reset,
            onClick: () => setAccentColor(defaultAccentColor),
        },
    ];

    return (
        <CardContainer page="settings">
            <Card
                id="settings-accent-color"
                title={t.settings.accentColor.title}
                desc={t.settings.accentColor.desc}
                canExpand={true}
                canMinimize={false}
            >
                <ColorContainer>
                    {(Object.keys(accentColors) as AccentColor[]).map(color => (
                        <Button
                            key={color}
                            variant="default"
                            className="!size-9 !rounded-full !p-0 ring-offset-2 ring-offset-zinc-200 dark:ring-offset-zinc-900"
                            style={{
                                backgroundColor: accentColors[color][500],
                            }}
                            ariaLabel={t.colors[color] ?? accentColors[color].name}
                            ariaPressed={accentColor === color}
                            onClick={() => setAccentColor(color)}
                        >
                            {accentColor === color && (
                                <span className="text-white">✓</span>
                            )}
                        </Button>
                    ))}
                </ColorContainer>

                <p className="mt-4 text-sm text-gray-600 dark:text-zinc-400">
                    {format(t.settings.accentColor.selected, {
                        name: t.colors[accentColor] ?? accentColors[accentColor].name,
                    })}
                </p>
            </Card>

            <Card
                id="settings-display-mode"
                title={t.settings.displayMode.title}
                desc={t.settings.displayMode.desc}
                canExpand={false}
                canMinimize={false}
            >
                <ColorContainer>
                    {modes.map(mode => (
                        <Button
                            key={mode.value}
                            variant={
                                mounted && theme === mode.value
                                    ? "default"
                                    : "outline"
                            }
                            className={
                                mounted && theme === mode.value
                                    ? "border border-[var(--accent-500)]"
                                    : ""
                            }
                            ariaPressed={mounted && theme === mode.value}
                            onClick={() => setTheme(mode.value)}
                        >
                            {mode.label}
                        </Button>
                    ))}
                </ColorContainer>
            </Card>

            <Card
                id="settings-language"
                title={t.settings.language.title}
                desc={t.settings.language.desc}
                canExpand={false}
                canMinimize={false}
            >
                <ColorContainer>
                    {languages.map(lang => (
                        <Button
                            key={lang.value}
                            variant={
                                mounted && preference === lang.value
                                    ? "default"
                                    : "outline"
                            }
                            className={
                                mounted && preference === lang.value
                                    ? "border border-[var(--accent-500)]"
                                    : ""
                            }
                            ariaPressed={mounted && preference === lang.value}
                            onClick={() => setLanguage(lang.value)}
                        >
                            {lang.label}
                        </Button>
                    ))}
                </ColorContainer>
            </Card>

            <Card
                id="settings-resets"
                title={t.settings.resets.title}
                desc={t.settings.resets.desc}
                canHide={false}
                canExpand={false}
                canMinimize={false}
            >
                <div className="space-y-3">
                    <HiddenCards />

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {resetActions.map(item => (
                            <div
                                key={item.label}
                                className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 p-3 dark:border-zinc-700"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium">
                                        {item.label}
                                    </p>
                                    <Button
                                        variant="default"
                                        className="shrink-0"
                                        onClick={item.onClick}
                                    >
                                        {item.actionLabel}
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/[0.03] p-3">
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-red-600 dark:text-red-400">
                                {t.settings.resets.restoreAllTitle}
                            </p>
                            <p className="text-xs text-neutral-500">
                                {t.settings.resets.restoreAllDesc}
                            </p>
                        </div>

                        <Button
                            variant="default"
                            className="shrink-0"
                            onClick={resetAllCardSettings}
                        >
                            {t.settings.resets.restoreAllButton}
                        </Button>
                    </div>
                </div>
            </Card>

        </CardContainer>
    );
}
