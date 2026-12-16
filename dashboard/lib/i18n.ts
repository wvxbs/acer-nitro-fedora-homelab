import pt from "@/app/dictionaries/pt.json";
import en from "@/app/dictionaries/en.json";

export type Locale = "pt" | "en";
export type LanguagePreference = "system" | Locale;
export type Dictionary = typeof pt;

export const DEFAULT_LOCALE: Locale = "pt";

export const dictionaries: Record<Locale, Dictionary> = {
    pt,
    en,
};

export function isLocale(value: unknown): value is Locale {
    return value === "pt" || value === "en";
}

export function isLanguagePreference(
    value: unknown,
): value is LanguagePreference {
    return value === "system" || isLocale(value);
}

export function resolveLocaleFromLanguages(
    languages: readonly string[] | undefined,
): Locale {
    if (!languages) return DEFAULT_LOCALE;

    for (const lang of languages) {
        const normalized = lang.toLowerCase();

        if (normalized.startsWith("pt")) return "pt";
        if (normalized.startsWith("en")) return "en";
    }

    return DEFAULT_LOCALE;
}

export function formatMessage(
    template: string,
    values: Record<string, string | number>,
): string {
    return template.replace(/\{(\w+)\}/g, (_, key: string) =>
        Object.hasOwn(values, key) ? String(values[key]) : `{${key}}`,
    );
}
