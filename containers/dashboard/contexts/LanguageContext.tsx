"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useSyncExternalStore,
    type ReactNode,
} from "react";

import {
    DEFAULT_LOCALE,
    dictionaries,
    formatMessage,
    isLanguagePreference,
    resolveLocaleFromLanguages,
    type Dictionary,
    type LanguagePreference,
    type Locale,
} from "@/lib/i18n";

const LANGUAGE_STORAGE_KEY = "homelab-dashboard-language";
const DEFAULT_PREFERENCE: LanguagePreference = "system";

interface LanguageContextValue {
    preference: LanguagePreference;
    locale: Locale;
    t: Dictionary;
    setLanguage: (preference: LanguagePreference) => void;
    format: (
        template: string,
        values: Record<string, string | number>,
    ) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

let cachedPreference: LanguagePreference = DEFAULT_PREFERENCE;
let preferenceLoaded = false;
const languageListeners = new Set<() => void>();

function readPreferenceFromStorage(): LanguagePreference {
    try {
        const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);

        if (isLanguagePreference(saved)) {
            return saved;
        }
    } catch {
        // Ignora falhas de acesso ao localStorage.
    }

    return DEFAULT_PREFERENCE;
}

function getPreferenceSnapshot(): LanguagePreference {
    if (!preferenceLoaded) {
        cachedPreference = readPreferenceFromStorage();
        preferenceLoaded = true;
    }

    return cachedPreference;
}

function getPreferenceServerSnapshot(): LanguagePreference {
    return DEFAULT_PREFERENCE;
}

function getBrowserLocaleSnapshot(): Locale {
    if (typeof navigator === "undefined") {
        return DEFAULT_LOCALE;
    }

    const languages =
        navigator.languages && navigator.languages.length > 0
            ? navigator.languages
            : navigator.language
                ? [navigator.language]
                : [];

    return resolveLocaleFromLanguages(languages);
}

function getBrowserLocaleServerSnapshot(): Locale {
    return DEFAULT_LOCALE;
}

function subscribeLanguage(listener: () => void) {
    languageListeners.add(listener);

    const handleStorage = (event: StorageEvent) => {
        if (event.key !== LANGUAGE_STORAGE_KEY) return;
        cachedPreference = readPreferenceFromStorage();
        preferenceLoaded = true;
        listener();
    };

    const handleBrowserLanguageChange = () => {
        listener();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("languagechange", handleBrowserLanguageChange);

    return () => {
        languageListeners.delete(listener);
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(
            "languagechange",
            handleBrowserLanguageChange,
        );
    };
}

function updatePreference(preference: LanguagePreference) {
    cachedPreference = preference;
    preferenceLoaded = true;

    try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, preference);
    } catch {
        // Ignora falhas de persistência no localStorage.
    }

    languageListeners.forEach(listener => listener());
}

export function LanguageProvider({ children }: { children: ReactNode }) {
    const preference = useSyncExternalStore(
        subscribeLanguage,
        getPreferenceSnapshot,
        getPreferenceServerSnapshot,
    );

    const browserLocale = useSyncExternalStore(
        subscribeLanguage,
        getBrowserLocaleSnapshot,
        getBrowserLocaleServerSnapshot,
    );

    const locale: Locale =
        preference === "system" ? browserLocale : preference;

    const setLanguage = useCallback((next: LanguagePreference) => {
        updatePreference(next);
    }, []);

    useEffect(() => {
        document.documentElement.lang = locale === "pt" ? "pt-BR" : "en";
    }, [locale]);

    const value = useMemo<LanguageContextValue>(
        () => ({
            preference,
            locale,
            t: dictionaries[locale],
            setLanguage,
            format: formatMessage,
        }),
        [preference, locale, setLanguage],
    );

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    const context = useContext(LanguageContext);

    if (!context) {
        throw new Error("useLanguage must be used within LanguageProvider");
    }

    return context;
}
