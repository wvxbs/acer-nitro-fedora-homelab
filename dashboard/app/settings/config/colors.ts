
export const accentColors = {
    // Vermelhos e rosas
    red: {
        name: "Vermelho",
        500: "#ef4444",
        700: "#b91c1c",
    },
    crimson: {
        name: "Carmesim",
        500: "#dc143c",
        700: "#990f2b",
    },
    coral: {
        name: "Coral",
        500: "#ff7f50",
        700: "#cc5529",
    },
    pink: {
        name: "Rosa",
        500: "#ec4899",
        700: "#be185d",
    },
    magenta: {
        name: "Magenta",
        500: "#d946ef",
        700: "#a21caf",
    },

    // Laranjas e amarelos
    orange: {
        name: "Laranja",
        500: "#f97316",
        700: "#c2410c",
    },
    amber: {
        name: "Âmbar",
        500: "#f59e0b",
        700: "#b45309",
    },
    yellow: {
        name: "Amarelo",
        500: "#facc15",
        700: "#ca8a04",
    },

    // Verdes
    lime: {
        name: "Verde-limão",
        500: "#84cc16",
        700: "#4d7c0f",
    },
    green: {
        name: "Verde",
        500: "#22c55e",
        700: "#15803d",
    },
    emerald: {
        name: "Esmeralda",
        500: "#10b981",
        700: "#047857",
    },
    teal: {
        name: "Verde-azulado",
        500: "#14b8a6",
        700: "#0f766e",
    },

    // Azuis
    cyan: {
        name: "Ciano",
        500: "#06b6d4",
        700: "#0e7490",
    },
    sky: {
        name: "Azul-céu",
        500: "#0ea5e9",
        700: "#0369a1",
    },
    blue: {
        name: "Azul",
        500: "#3b82f6",
        700: "#1d4ed8",
    },
    cobalt: {
        name: "Cobalto",
        500: "#0047ab",
        700: "#003075",
    },
    navy: {
        name: "Azul-marinho",
        500: "#1e3a8a",
        700: "#172554",
    },

    // Roxos
    indigo: {
        name: "Índigo",
        500: "#6366f1",
        700: "#4338ca",
    },
    violet: {
        name: "Violeta",
        500: "#8b5cf6",
        700: "#6d28d9",
    },
    purple: {
        name: "Roxo",
        500: "#a855f7",
        700: "#7e22ce",
    },

    // Terrosos
    brown: {
        name: "Marrom",
        500: "#8b4513",
        700: "#5c2c0a",
    },
    copper: {
        name: "Cobre",
        500: "#b87333",
        700: "#804d1e",
    },

    // Neutros
    gray: {
        name: "Cinza",
        500: "#6b7280",
        700: "#374151",
    },
    slate: {
        name: "Ardósia",
        500: "#64748b",
        700: "#334155",
    },
} as const;

export type AccentColor = keyof typeof accentColors;