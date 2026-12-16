"use client";

import {
    createContext,
    useCallback,
    useContext,
    useSyncExternalStore,
    type ReactNode,
} from "react";

const STORAGE_KEY = "homelab-dashboard-cards-v2";

export type CardExpandMode = "two" | "full";

export interface DashboardCardsState {
    hidden: string[];
    basic: string[];
    expanded: Record<string, CardExpandMode>;
    orders: Record<string, string[]>;
}

interface DashboardCardsContextValue extends DashboardCardsState {
    ready: boolean;

    hideCard: (id: string) => void;
    restoreCard: (id: string) => void;
    restoreAllCards: () => void;

    toggleBasic: (id: string) => void;
    toggleExpanded: (id: string, maxSteps?: 1 | 2) => void;

    setOrder: (page: string, order: string[]) => void;
    getOrder: (page: string) => string[];

    resetCardOrder: () => void;
    resetCardSizes: () => void;
    resetCardViews: () => void;
    resetAllCardSettings: () => void;
}

const initialState: DashboardCardsState = {
    hidden: [],
    basic: [],
    expanded: {},
    orders: {},
};

const CardsContext =
    createContext<DashboardCardsContextValue | null>(null);

function sanitizeIds(list: unknown): string[] {
    if (!Array.isArray(list)) return [];

    return [
        ...new Set(
            list.filter(
                (id): id is string =>
                    typeof id === "string" && id.length > 0,
            ),
        ),
    ];
}

function normalizeExpanded(
    savedExpanded: unknown,
    basic: string[],
): Record<string, CardExpandMode> {
    const result: Record<string, CardExpandMode> = {};

    // Migração do formato legado (array de IDs expandidos).
    if (Array.isArray(savedExpanded)) {
        for (const id of sanitizeIds(savedExpanded)) {
            if (!basic.includes(id)) {
                result[id] = "two";
            }
        }
        return result;
    }

    if (savedExpanded && typeof savedExpanded === "object") {
        for (const [id, mode] of Object.entries(savedExpanded)) {
            if (
                id.length > 0 &&
                !basic.includes(id) &&
                (mode === "two" || mode === "full")
            ) {
                result[id] = mode;
            }
        }
    }

    return result;
}

function normalizeOrders(
    savedOrders: unknown,
): Record<string, string[]> {
    if (!savedOrders || typeof savedOrders !== "object") return {};

    const result: Record<string, string[]> = {};

    for (const [page, order] of Object.entries(savedOrders)) {
        if (page.length > 0 && Array.isArray(order)) {
            result[page] = sanitizeIds(order);
        }
    }

    return result;
}

function normalizeState(
    saved: Partial<Omit<DashboardCardsState, "expanded">> & {
        expanded?: unknown;
    },
): DashboardCardsState {
    const basic = sanitizeIds(saved.basic);

    return {
        hidden: sanitizeIds(saved.hidden),
        basic,
        expanded: normalizeExpanded(saved.expanded, basic),
        orders: normalizeOrders(saved.orders),
    };
}

let cachedState: DashboardCardsState = initialState;
let stateLoaded = false;
const stateListeners = new Set<() => void>();

function readCardsFromStorage(): DashboardCardsState {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (saved) {
            return normalizeState(JSON.parse(saved));
        }
    } catch (error) {
        console.error(
            "Erro ao carregar configurações dos cards:",
            error,
        );
    }

    return initialState;
}

function getCardsSnapshot(): DashboardCardsState {
    if (!stateLoaded) {
        cachedState = readCardsFromStorage();
        stateLoaded = true;
    }

    return cachedState;
}

function getCardsServerSnapshot(): DashboardCardsState {
    return initialState;
}

function subscribeCards(listener: () => void) {
    stateListeners.add(listener);

    const handleStorage = (event: StorageEvent) => {
        if (event.key !== STORAGE_KEY) return;
        cachedState = readCardsFromStorage();
        stateLoaded = true;
        listener();
    };

    window.addEventListener("storage", handleStorage);

    return () => {
        stateListeners.delete(listener);
        window.removeEventListener("storage", handleStorage);
    };
}

function updateCardsState(
    updater: (current: DashboardCardsState) => DashboardCardsState,
) {
    const current = getCardsSnapshot();
    const next = updater(current);

    cachedState = next;
    stateLoaded = true;

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
        console.error(
            "Erro ao salvar configurações dos cards:",
            error,
        );
    }

    stateListeners.forEach(listener => listener());
}

const emptySubscribe = () => () => {};

export function DashboardCardsProvider({
    children,
}: {
    children: ReactNode;
}) {
    const state = useSyncExternalStore(
        subscribeCards,
        getCardsSnapshot,
        getCardsServerSnapshot,
    );

    const ready = useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false,
    );

    const hideCard = useCallback((id: string) => {
        updateCardsState(current => ({
            ...current,
            hidden: current.hidden.includes(id)
                ? current.hidden
                : [...current.hidden, id],
        }));
    }, []);

    const restoreCard = useCallback((id: string) => {
        updateCardsState(current => ({
            ...current,
            hidden: current.hidden.filter(card => card !== id),
        }));
    }, []);

    const restoreAllCards = useCallback(() => {
        updateCardsState(current => ({
            ...current,
            hidden: [],
        }));
    }, []);

    const toggleBasic = useCallback((id: string) => {
        updateCardsState(current => {
            const isBasic = current.basic.includes(id);
            const nextExpanded = { ...current.expanded };
            delete nextExpanded[id];

            return {
                ...current,

                // Básico -> Normal
                // Normal/Expandido -> Básico
                basic: isBasic
                    ? current.basic.filter(card => card !== id)
                    : [...current.basic, id],

                // Remove qualquer estado anterior.
                expanded: nextExpanded,
            };
        });
    }, []);

    const toggleExpanded = useCallback((id: string, maxSteps: 1 | 2 = 2) => {
        updateCardsState(current => {
            const currentMode = current.expanded[id];
            const nextExpanded = { ...current.expanded };

            if (!currentMode) {
                nextExpanded[id] = "two";
            } else if (currentMode === "two" && maxSteps === 2) {
                nextExpanded[id] = "full";
            } else {
                delete nextExpanded[id];
            }

            return {
                ...current,
                expanded: nextExpanded,

                // Remove qualquer estado anterior.
                basic: current.basic.filter(
                    card => card !== id
                ),
            };
        });
    }, []);

    const setOrder = useCallback(
        (page: string, order: string[]) => {
            const cleanOrder = sanitizeIds(order);

            updateCardsState(current => ({
                ...current,
                orders: {
                    ...current.orders,
                    [page]: cleanOrder,
                },
            }));
        },
        [],
    );

    const getOrder = useCallback(
        (page: string) => state.orders[page] ?? [],
        [state.orders],
    );

    const resetCardOrder = useCallback(() => {
        updateCardsState(current => ({
            ...current,
            orders: {},
        }));
    }, []);

    const resetCardSizes = useCallback(() => {
        updateCardsState(current => ({
            ...current,
            expanded: {},
        }));
    }, []);

    const resetCardViews = useCallback(() => {
        updateCardsState(current => ({
            ...current,
            basic: [],
        }));
    }, []);

    const resetAllCardSettings = useCallback(() => {
        updateCardsState(() => initialState);
    }, []);

    return (
        <CardsContext.Provider
            value={{
                ...state,
                ready,
                hideCard,
                restoreCard,
                restoreAllCards,
                toggleBasic,
                toggleExpanded,
                setOrder,
                getOrder,
                resetCardOrder,
                resetCardSizes,
                resetCardViews,
                resetAllCardSettings,
            }}
        >
            {children}
        </CardsContext.Provider>
    );
}

export function useDashboardCards() {
    const context = useContext(CardsContext);

    if (!context) {
        throw new Error(
            "useDashboardCards must be used within DashboardCardsProvider",
        );
    }

    return context;
}
