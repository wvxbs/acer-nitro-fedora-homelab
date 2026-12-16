"use client";

import {
    Children,
    createContext,
    isValidElement,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type DragEvent,
    type ReactElement,
} from "react";

import type { ContainerProps, ManagedCardProps } from "@/types/layout";
import { useDashboardCards } from "@/contexts/CardsContext";

const FLIP_DURATION = 350;
const FLIP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

type CardPosition = {
    left: number;
    top: number;
};

export interface CardGridContextValue {
    draggingId: string | null;
    dragOverId: string | null;
    gridColumns: number;
    onRowSpanChange: () => void;
    onDragStart: (event: DragEvent<HTMLElement>) => void;
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: (event: DragEvent<HTMLElement>) => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
}

const CardGridContext = createContext<CardGridContextValue | null>(null);

export function useCardGrid() {
    return useContext(CardGridContext);
}

export default function CardContainer({
    children,
    page = "default",
}: ContainerProps) {
    const {
        ready,
        orders,
        setOrder,
        hidden,
        basic,
        expanded,
    } = useDashboardCards();

    const containerRef = useRef<HTMLDivElement>(null);
    const previousPositions = useRef(new Map<string, CardPosition>());
    const animations = useRef(new Map<string, Animation>());
    const initialized = useRef(false);
    const draggingRef = useRef<string | null>(null);
    const dragFrameRef = useRef<number | null>(null);

    const [dragging, setDragging] = useState<string | null>(null);
    const [dragOver, setDragOver] = useState<string | null>(null);
    const [gridColumns, setGridColumns] = useState(3);
    const [layoutTick, setLayoutTick] = useState(0);

    const cards = useMemo(
        () =>
            Children.toArray(children).filter(
                isValidElement,
            ) as ReactElement<ManagedCardProps>[],
        [children],
    );

    const ids = useMemo(
        () => [
            ...new Set(
                cards
                    .map(card => card.props.id)
                    .filter(
                        (id): id is string =>
                            typeof id === "string" && id.length > 0,
                    ),
            ),
        ],
        [cards],
    );

    const order = useMemo(() => {
        const saved = orders[page] ?? [];

        return [
            ...new Set([
                ...saved.filter(id => ids.includes(id)),
                ...ids.filter(id => !saved.includes(id)),
            ]),
        ];
    }, [orders, page, ids]);

    const sortedCards = useMemo(() => {
        const positions = new Map(
            order.map((id, index) => [id, index]),
        );

        return [...cards].sort((a, b) =>
            (positions.get(a.props.id) ?? Number.MAX_SAFE_INTEGER) -
            (positions.get(b.props.id) ?? Number.MAX_SAFE_INTEGER)
        );
    }, [cards, order]);

    const expandedKey = useMemo(
        () =>
            Object.entries(expanded)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([id, mode]) => `${id}:${mode}`)
                .join("|"),
        [expanded],
    );

    const orderKey = order.join("|");
    const hiddenKey = hidden.join("|");
    const basicKey = basic.join("|");
    const idsKey = ids.join("|");

    // Detecta o número atual de colunas do grid responsivo.
    useEffect(() => {
        const container = containerRef.current;

        if (!container) return;

        const updateColumns = () => {
            const template = getComputedStyle(container).gridTemplateColumns.trim();

            if (!template || template === "none") return;

            const count = template.split(/\s+/).length;

            setGridColumns(current => (current === count ? current : count));
        };

        const observer = new ResizeObserver(updateColumns);

        observer.observe(container);
        updateColumns();

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        return () => {
            if (dragFrameRef.current != null) {
                cancelAnimationFrame(dragFrameRef.current);
            }
        };
    }, []);

    const handleRowSpanChange = useCallback(() => {
        setLayoutTick(tick => tick + 1);
    }, []);

    // Obtém a posição atual de todos os cards.
    const getPositions = useCallback(() => {
        const elements = containerRef.current?.querySelectorAll<HTMLElement>(
            "[data-dashboard-card]",
        );

        const positions = new Map<string, CardPosition>();

        elements?.forEach(element => {
            const id = element.dataset.dashboardCard;

            if (!id) return;

            const rect = element.getBoundingClientRect();

            positions.set(id, {
                left: rect.left,
                top: rect.top,
            });
        });

        return positions;
    }, []);

    // Anima somente o deslocamento dos cards após uma reorganização.
    useLayoutEffect(() => {
        if (!ready) {
            previousPositions.current = getPositions();
            return;
        }

        animations.current.forEach(animation => animation.cancel());
        animations.current.clear();

        const currentPositions = getPositions();

        if (!initialized.current) {
            initialized.current = true;
            previousPositions.current = currentPositions;
            return;
        }

        const elements = containerRef.current?.querySelectorAll<HTMLElement>(
            "[data-dashboard-card]",
        );

        elements?.forEach(element => {
            const id = element.dataset.dashboardCard;

            if (!id) return;

            const previous = previousPositions.current.get(id);
            const current = currentPositions.get(id);

            if (!previous || !current) return;

            const deltaX = previous.left - current.left;
            const deltaY = previous.top - current.top;

            if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) {
                return;
            }

            const animation = element.animate(
                [
                    {
                        transform: `translate3d(${deltaX}px, ${deltaY}px, 0)`,
                    },
                    {
                        transform: "translate3d(0, 0, 0)",
                    },
                ],
                {
                    duration: FLIP_DURATION,
                    easing: FLIP_EASING,
                },
            );

            animations.current.set(id, animation);

            animation.onfinish = () => {
                if (animations.current.get(id) === animation) {
                    animations.current.delete(id);
                }
            };
        });

        previousPositions.current = currentPositions;
    }, [
        ready,
        page,
        orderKey,
        hiddenKey,
        basicKey,
        expandedKey,
        idsKey,
        layoutTick,
        getPositions,
    ]);

    const handleDragEnd = useCallback(() => {
        if (dragFrameRef.current != null) {
            cancelAnimationFrame(dragFrameRef.current);
            dragFrameRef.current = null;
        }

        draggingRef.current = null;
        setDragging(null);
        setDragOver(null);
    }, []);

    const handleDragStart = useCallback(
        (event: DragEvent<HTMLElement>) => {
            const id = event.currentTarget.dataset.dashboardCard;
            const target = event.target as HTMLElement | null;

            if (!id || target?.closest("button, input, textarea, select, [data-no-drag]")) {
                event.preventDefault();
                return;
            }

            draggingRef.current = id;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", id);

            const cardElement = event.currentTarget;

            if (cardElement && event.dataTransfer.setDragImage) {
                const rect = cardElement.getBoundingClientRect();

                event.dataTransfer.setDragImage(
                    cardElement,
                    Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
                    Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
                );
            }

            if (dragFrameRef.current != null) {
                cancelAnimationFrame(dragFrameRef.current);
            }

            // Adia a mudança visual de opacidade para não afetar o snapshot nativo do drag.
            dragFrameRef.current = requestAnimationFrame(() => {
                dragFrameRef.current = null;
                setDragging(id);
            });
        },
        [],
    );

    const handleDragOver = useCallback(
        (event: DragEvent<HTMLElement>) => {
            const id = event.currentTarget.dataset.dashboardCard;
            const activeId = draggingRef.current;

            if (!id || !activeId) return;

            event.preventDefault();
            event.dataTransfer.dropEffect = "move";

            if (id !== activeId) {
                setDragOver(current => (current === id ? current : id));
            }
        },
        [],
    );

    const handleDragLeave = useCallback(
        (event: DragEvent<HTMLElement>) => {
            const id = event.currentTarget.dataset.dashboardCard;
            const related = event.relatedTarget as Node | null;

            if (!id || (related && event.currentTarget.contains(related))) {
                return;
            }

            setDragOver(current => (current === id ? null : current));
        },
        [],
    );

    const handleDrop = useCallback(
        (event: DragEvent<HTMLElement>) => {
            event.preventDefault();
            event.stopPropagation();

            const targetId = event.currentTarget.dataset.dashboardCard;
            const sourceId =
                draggingRef.current ||
                event.dataTransfer.getData("text/plain");

            if (!sourceId || !targetId || sourceId === targetId) {
                handleDragEnd();
                return;
            }

            const sourceIndex = order.indexOf(sourceId);
            const targetIndex = order.indexOf(targetId);

            if (sourceIndex === -1 || targetIndex === -1) {
                handleDragEnd();
                return;
            }

            const updated = [...order];

            updated.splice(sourceIndex, 1);
            updated.splice(targetIndex, 0, sourceId);

            previousPositions.current = getPositions();

            setOrder(page, updated);

            handleDragEnd();
        },
        [order, page, setOrder, getPositions, handleDragEnd],
    );

    const gridContextValue = useMemo<CardGridContextValue>(
        () => ({
            draggingId: dragging,
            dragOverId: dragOver,
            gridColumns,
            onRowSpanChange: handleRowSpanChange,
            onDragStart: handleDragStart,
            onDragOver: handleDragOver,
            onDragLeave: handleDragLeave,
            onDrop: handleDrop,
            onDragEnd: handleDragEnd,
        }),
        [
            dragging,
            dragOver,
            gridColumns,
            handleRowSpanChange,
            handleDragStart,
            handleDragOver,
            handleDragLeave,
            handleDrop,
            handleDragEnd,
        ],
    );

    return (
        <CardGridContext.Provider value={gridContextValue}>
            <div
                ref={containerRef}
                className="
                    mx-auto mt-1 grid w-full min-w-0
                    grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3
                "
                style={{
                    gridAutoRows: "1px",
                    gridAutoFlow: "row dense",
                }}
            >
                {sortedCards.map(card => {
                    const id = card.props.id;

                    if (id && hidden.includes(id)) return null;

                    return card;
                })}
            </div>
        </CardGridContext.Provider>
    );
}
