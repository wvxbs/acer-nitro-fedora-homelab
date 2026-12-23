"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import type { CardProps } from "@/types/layout";
import { useDashboardCards } from "@/contexts/CardsContext";
import { useCardGrid } from "@/components/layout/CardContainer";
import { useLanguage } from "@/contexts/LanguageContext";

const GRID_GAP = 24;
const GRID_ROW_HEIGHT = 1;

type ContentMode = "basic" | "normal" | "expanded";

export default function Card({
    id,
    title,
    desc,
    subtitle,
    children,
    basicContent,
    expandedContent,
    dragging = false,
    dragOver = false,
    canHide = true,
    canMinimize = true,
    canExpand = true,
    expandedClassName = "sm:col-span-2",
    fullExpandedClassName = "col-span-full",
    gridColumns = 3,
    onRowSpanChange,
    className = "",
    contentClassName = "",
    onDragStart,
    onDragOver,
    onDragLeave,
    onDrop,
    onDragEnd,
}: CardProps) {
    const {
        hidden,
        basic,
        expanded,
        hideCard,
        toggleBasic,
        toggleExpanded,
    } = useDashboardCards();
    const cardGrid = useCardGrid();
    const { t, format } = useLanguage();

    const effectiveGridColumns = cardGrid?.gridColumns ?? gridColumns;
    const effectiveRowSpanChange = onRowSpanChange ?? cardGrid?.onRowSpanChange;

    const articleRef = useRef<HTMLElement>(null);
    const lastRowSpanRef = useRef<number | null>(null);
    const onRowSpanChangeRef = useRef(effectiveRowSpanChange);

    useEffect(() => {
        onRowSpanChangeRef.current = effectiveRowSpanChange;
    }, [effectiveRowSpanChange]);

    const hasId = Boolean(id);

    const isDragging = dragging || (hasId && cardGrid?.draggingId === id);
    const isDragOver = dragOver || (hasId && cardGrid?.dragOverId === id);

    const isHidden = hasId && hidden.includes(id!);

    const isMinimized =
        hasId && basicContent != null && basic.includes(id!);

    const expandMode = hasId ? expanded[id!] : undefined;
    const isExpanded = Boolean(expandMode);

    // O modo básico tem prioridade sobre o expandido.
    const contentMode: ContentMode =
        isMinimized && basicContent != null
            ? "basic"
            : isExpanded
                ? "expanded"
                : "normal";

    const syncRowSpan = useCallback((notify: boolean) => {
        const element = articleRef.current;

        if (!element) return;

        const height = element.getBoundingClientRect().height;

        const nextSpan = Math.max(
            1,
            Math.ceil(
                (height + GRID_GAP) /
                (GRID_ROW_HEIGHT + GRID_GAP)
            )
        );

        if (lastRowSpanRef.current === nextSpan) return;

        const hadPrevious = lastRowSpanRef.current !== null;
        lastRowSpanRef.current = nextSpan;
        element.style.gridRowEnd = `span ${nextSpan}`;

        if (notify && hadPrevious) {
            onRowSpanChangeRef.current?.();
        }
    }, []);

    // Atualiza o rowSpan antes do FLIP do CardContainer quando o modo muda.
    useLayoutEffect(() => {
        if (isHidden) {
            lastRowSpanRef.current = null;
            return;
        }
        syncRowSpan(false);
    }, [isHidden, contentMode, expandMode, effectiveGridColumns, syncRowSpan]);

    // Acompanha alterações assíncronas de altura no grid Masonry.
    useEffect(() => {
        const element = articleRef.current;

        if (!element || isHidden) return;

        const observer = new ResizeObserver(() => syncRowSpan(true));

        observer.observe(element);
        syncRowSpan(false);

        return () => observer.disconnect();
    }, [isHidden, syncRowSpan]);

    if (isHidden) return null;

    const controlClass = (enabled: boolean, color: string) => `
        traffic-light
        ${color}
        ${!enabled ? "opacity-40 cursor-not-allowed" : ""}
    `;

    const content = {
        basic: basicContent ?? children,
        normal: children,
        expanded: expandedContent ?? children,
    }[contentMode];

    const spanClassName =
        contentMode === "expanded"
            ? expandMode === "full"
                ? fullExpandedClassName
                : expandedClassName
            : "col-span-1";

    const maxExpandSteps: 1 | 2 = effectiveGridColumns >= 3 ? 2 : 1;

    const expandTitle = !canExpand
        ? t.card.expandUnavailable
        : expandMode === "full" ||
            (expandMode === "two" && maxExpandSteps === 1)
            ? t.card.restoreSize
            : expandMode === "two"
                ? t.card.expandFull
                : maxExpandSteps === 2
                    ? t.card.expandTwo
                    : t.card.expand;

    return (
        <article
            ref={articleRef}
            data-dashboard-card={id}
            data-card-state={contentMode}
            data-expand-mode={expandMode ?? "normal"}
            draggable={hasId}
            onDragStart={onDragStart ?? cardGrid?.onDragStart}
            onDragOver={onDragOver ?? cardGrid?.onDragOver}
            onDragLeave={onDragLeave ?? cardGrid?.onDragLeave}
            onDrop={onDrop ?? cardGrid?.onDrop}
            onDragEnd={onDragEnd ?? cardGrid?.onDragEnd}
            style={{
                alignSelf: "start",
            }}
            className={`
                glass-card
                min-w-0 w-full h-fit
                rounded-xl p-4
                select-none

                transition-[opacity,box-shadow,border-color,background-color]
                duration-300 ease-in-out

                ${spanClassName}
                ${isDragging ? "opacity-40" : "opacity-100"}
                ${isDragOver ? "ring-2 ring-[var(--accent-700)]" : ""}
                ${className}
            `}
        >
            {/* Cabeçalho */}
            <header className="mb-4 flex min-w-0 items-start gap-3">
                {hasId && (
                    <div
                        className="flex shrink-0 items-center gap-1.5 pt-1"
                        aria-label={format(t.card.controlsAriaLabel, {
                            title: title ?? t.card.fallbackTitle,
                        })}
                    >
                        <button
                            type="button"
                            disabled={!canHide}
                            onClick={() => hideCard(id!)}
                            title={
                                canHide
                                    ? t.card.hide
                                    : t.card.hideUnavailable
                            }
                            aria-label={t.card.hide}
                            className={controlClass(
                                canHide,
                                "traffic-light-red"
                            )}
                        />

                        <button
                            type="button"
                            disabled={!canMinimize || basicContent == null}
                            onClick={() => toggleBasic(id!)}
                            title={
                                !canMinimize || basicContent == null
                                    ? t.card.basicUnavailable
                                    : isMinimized
                                        ? t.card.restoreView
                                        : t.card.basicView
                            }
                            aria-label={t.card.toggleBasic}
                            aria-pressed={isMinimized}
                            className={controlClass(
                                canMinimize && basicContent != null,
                                "traffic-light-yellow"
                            )}
                        />

                        <button
                            type="button"
                            disabled={!canExpand}
                            onClick={() => toggleExpanded(id!, maxExpandSteps)}
                            title={expandTitle}
                            aria-label={t.card.toggleExpand}
                            aria-pressed={isExpanded}
                            className={controlClass(
                                canExpand,
                                "traffic-light-green"
                            )}
                        />
                    </div>
                )}

                <div className="min-w-0 flex-1">
                    {title && (
                        <h2 className="truncate text-lg font-bold text-black dark:text-white">
                            {title}
                        </h2>
                    )}

                    {(subtitle || desc) && (
                        <p className="mt-0.5 truncate text-sm text-neutral-500 dark:text-zinc-400">
                            {subtitle ?? desc}
                        </p>
                    )}
                </div>
            </header>

            {/* Conteúdo */}
            <section
                key={contentMode}
                data-card-content={contentMode}
                className={`
                    card-content-transition
                    min-w-0
                    ${contentClassName}
                `}
            >
                {content}
            </section>
        </article>
    );
}
