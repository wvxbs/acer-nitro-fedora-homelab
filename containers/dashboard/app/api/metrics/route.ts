
import { NextResponse } from "next/server";
import type {
    HostMetrics,
    MetricsProps,
    MetricsResponse,
    TimeMachineVolumeInfo,
} from "@/types/metrics";

interface MetricsSource {
    key: string;
    url: string;
    order: number;
    id: string;
    name: string;
}

function getSourceName(
    sourceKey: string,
    sourceUrl: string,
): string {
    const suffix = sourceKey.replace("HOST_METRICS_URL", "");
    const configuredName = process.env[`HOST_METRICS_NAME${suffix}`]?.trim();

    if (configuredName) return configuredName;

    try {
        return new URL(sourceUrl).hostname;
    } catch {
        return sourceKey;
    }
}

function isValidMetricsPayload(data: unknown): data is MetricsProps {
    if (!data || typeof data !== "object") return false;

    const metrics = data as Partial<MetricsProps>;

    return Boolean(
        metrics.cpu &&
        metrics.ram &&
        metrics.network &&
        metrics.disks &&
        typeof metrics.disks === "object",
    );
}

function normalizeTimeMachine(
    data: MetricsProps,
    source: MetricsSource,
): Record<string, TimeMachineVolumeInfo> {
    const received = data.timeMachine;

    if (
        !received ||
        typeof received !== "object" ||
        Array.isArray(received)
    ) {
        return {};
    }

    const normalized: Record<string, TimeMachineVolumeInfo> = {};

    for (const [agentId, volume] of Object.entries(received)) {
        const match = agentId.match(/^backup-(\d+)$/);

        if (!match) {
            normalized[agentId] = volume;
            continue;
        }

        const index = match[1];

        // Compatibilidade com a configuração atual do Nitro.
        // Outros hosts podem declarar seus próprios IDs usando
        // HOST_METRICS_TIME_MACHINE_ID{hostSuffix}_{index}.
        const hostSuffix = source.key.replace("HOST_METRICS_URL", "");
        const genericId = process.env[
            `HOST_METRICS_TIME_MACHINE_ID${hostSuffix}_${index}`
        ]?.trim();

        const legacyId = source.order === 1
            ? process.env[`NITRO_TIME_MACHINE_ID_${index}`]?.trim()
            : undefined;

        const configuredId = genericId || legacyId || agentId;

        normalized[configuredId] = volume;
    }

    return normalized;
}

function getSources(): MetricsSource[] {
    return Object.entries(process.env)
        .filter(([key, value]) =>
            /^HOST_METRICS_URL\d*$/.test(key) &&
            Boolean(value?.trim()),
        )
        .map(([key, value]) => {
            const suffix = key.replace("HOST_METRICS_URL", "");
            const order = key === "HOST_METRICS_URL"
                ? 1
                : Number(suffix);

            const url = value!.trim();
            const name = getSourceName(key, url);

            return {
                key,
                url,
                order,
                id: name,
                name,
            };
        })
        .sort((a, b) => a.order - b.order);
}

export async function GET() {
    const token = process.env.HOST_METRICS_TOKEN;

    if (!token) {
        return NextResponse.json(
            { error: "HOST_METRICS_TOKEN not configured" },
            { status: 503 },
        );
    }

    const sources = getSources();

    if (!sources.length) {
        return NextResponse.json(
            { error: "No metrics sources configured" },
            { status: 503 },
        );
    }

    const results = await Promise.all(
        sources.map(async (source): Promise<HostMetrics | null> => {
            try {
                const response = await fetch(source.url, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    cache: "no-store",
                    signal: AbortSignal.timeout(4000),
                });

                if (!response.ok) {
                    console.error(
                        `[Metrics API] ${source.key}: HTTP ${response.status}`,
                    );
                    return null;
                }

                const data: unknown = await response.json();

                if (!isValidMetricsPayload(data)) {
                    console.error(
                        `[Metrics API] ${source.key}: invalid metrics payload`,
                    );
                    return null;
                }

                const timeMachine = normalizeTimeMachine(data, source);

                console.info(
                    `[Metrics API] ${source.key} (${source.id}): ` +
                    `Time Machine volumes: ${
                        Object.keys(timeMachine).join(", ") || "none"
                    }`,
                );

                return {
                    ...data,
                    id: source.id,
                    name: source.name,
                    timeMachine,
                };
            } catch (error) {
                console.error(`[Metrics API] ${source.key}:`, error);
                return null;
            }
        }),
    );

    const hosts = results.filter(
        (host): host is HostMetrics => host !== null,
    );

    if (!hosts.length) {
        return NextResponse.json(
            { error: "All metrics sources are unavailable" },
            { status: 502 },
        );
    }

    const payload: MetricsResponse = { hosts };

    return NextResponse.json(payload, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}