"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useSyncExternalStore,
} from "react";

import {
    ThemeProvider as NextThemesProvider,
    useTheme as useNextTheme,
} from "next-themes";

import {
    accentColors,
    AccentColor,
} from "@/app/settings/config/colors";

const ACCENT_STORAGE_KEY = "accent-color";
const DEFAULT_ACCENT: AccentColor = "red";

type AccentContextType = {
    accentColor: AccentColor;
    setAccentColor: (color: AccentColor) => void;
};

const AccentContext = createContext<AccentContextType | null>(null);

let cachedAccent: AccentColor = DEFAULT_ACCENT;
let accentLoaded = false;
const accentListeners = new Set<() => void>();

function readAccentFromStorage(): AccentColor {
    try {
        const saved = localStorage.getItem(ACCENT_STORAGE_KEY);

        if (saved && Object.hasOwn(accentColors, saved)) {
            return saved as AccentColor;
        }
    } catch {
        // Ignora falhas de acesso ao localStorage.
    }

    return DEFAULT_ACCENT;
}

function getAccentSnapshot(): AccentColor {
    if (!accentLoaded) {
        cachedAccent = readAccentFromStorage();
        accentLoaded = true;
    }

    return cachedAccent;
}

function getAccentServerSnapshot(): AccentColor {
    return DEFAULT_ACCENT;
}

function subscribeAccent(listener: () => void) {
    accentListeners.add(listener);

    const handleStorage = (event: StorageEvent) => {
        if (event.key !== ACCENT_STORAGE_KEY) return;
        cachedAccent = readAccentFromStorage();
        accentLoaded = true;
        listener();
    };

    window.addEventListener("storage", handleStorage);

    return () => {
        accentListeners.delete(listener);
        window.removeEventListener("storage", handleStorage);
    };
}

function updateAccentColor(color: AccentColor) {
    cachedAccent = color;
    accentLoaded = true;

    try {
        localStorage.setItem(ACCENT_STORAGE_KEY, color);
    } catch {
        // Ignora falhas de persistência no localStorage.
    }

    accentListeners.forEach(listener => listener());
}

function AccentProvider({ children }: { children: React.ReactNode }) {
    const accentColor = useSyncExternalStore(
        subscribeAccent,
        getAccentSnapshot,
        getAccentServerSnapshot,
    );

    const setAccentColor = useCallback((color: AccentColor) => {
        updateAccentColor(color);
    }, []);

    // Atualiza CSS Variables quando a cor de destaque muda.
    useEffect(() => {
        const color = accentColors[accentColor];

        document.documentElement.style.setProperty(
            "--accent-500",
            color[500]
        );

        document.documentElement.style.setProperty(
            "--accent-700",
            color[700]
        );
    }, [accentColor]);

    return (
        <AccentContext.Provider value={{ accentColor, setAccentColor }}>
            {children}
        </AccentContext.Provider>
    );
}

export function ThemeProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <NextThemesProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
            storageKey="theme"
        >
            <AccentProvider>
                {children}
            </AccentProvider>
        </NextThemesProvider>
    );
}

// Hook unificado para acessar todas as preferências.
export function useAppTheme() {
    const accent = useContext(AccentContext);
    const theme = useNextTheme();

    if (!accent) {
        throw new Error("useAppTheme must be used within ThemeProvider");
    }

    return {
        ...accent,
        theme: theme.theme,
        setTheme: theme.setTheme,
        resolvedTheme: theme.resolvedTheme,
        systemTheme: theme.systemTheme,
    };
}
