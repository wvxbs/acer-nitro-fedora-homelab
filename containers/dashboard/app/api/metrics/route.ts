import { connection, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";

import type {
    HostMetrics,
    MetricsProps,
    MetricsResponse,
    TimeMachineVolumeInfo,
} from "@/types/metrics";

interface MetricsSource {
    metricsUrl: string;
    id: string;
    name: string;
}

interface TimeMachineVolume {
    id: string;
    hostId: string;
}

interface AppConfig {
    security?: { metricsToken?: string };
    hosts?: MetricsSource[];
    timeMachine?: TimeMachineVolume[];
}

async function readConfig(): Promise<AppConfig> {
    const configuredPath = process.env.HOMELAB_CONFIG_FILE ?? "/etc/homelab/config.json";
    const path = await stat(configuredPath)
        .then(info => info.isFile() ? configuredPath : "/etc/homelab/config.example.json")
        .catch(() => "/etc/homelab/config.example.json");

    return JSON.parse(await readFile(path, "utf8")) as AppConfig;
}

function isValidMetricsPayload(data: unknown): data is MetricsProps {
    if (!data || typeof data !== "object") {
        return false;
    }

    const metrics = data as Partial<MetricsProps>;

    return Boolean(
        metrics.cpu &&
        typeof metrics.cpu === "object" &&
        metrics.timeMachine &&
        typeof metrics.timeMachine === "object",
    );
}

function normalizeTimeMachine(
    data: MetricsProps,
    hostId: string,
    configuredVolumes: TimeMachineVolume[],
): Record<string, TimeMachineVolumeInfo> {
    const received = data.timeMachine ?? {};

    const hostVolumes = configuredVolumes.filter(
        volume => volume.hostId === hostId,
    );

    const normalized: Record<string, TimeMachineVolumeInfo> = {};

    for (const configuredVolume of hostVolumes) {
        const volume = received[configuredVolume.id];

        if (!volume) {
            continue;
        }

        normalized[configuredVolume.id] = volume;
    }

    return normalized;
}

export async function GET() {
    await connection();
    
    const config = await readConfig();
    const token = config.security?.metricsToken?.trim() ?? "";
    const sources = config.hosts ?? [];
    const configuredVolumes = config.timeMachine ?? [];

    const results = await Promise.all(
        sources.map(async (source): Promise<HostMetrics | null> => {
            try {
                const response = await fetch(source.metricsUrl, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    cache: "no-store",
                    signal: AbortSignal.timeout(4000),
                });

                if (!response.ok) {
                    console.error(
                        `[Metrics API] ${source.id}: HTTP ${response.status}`,
                    );

                    return null;
                }

                const data: unknown = await response.json();

                if (!isValidMetricsPayload(data)) {
                    console.error(
                        `[Metrics API] ${source.id}: invalid metrics payload`,
                    );

                    return null;
                }

                const timeMachine = normalizeTimeMachine(
                    data,
                    source.id,
                    configuredVolumes,
                );

                return {
                    ...data,
                    id: source.id,
                    name: source.name,
                    timeMachine,
                };
            } catch (error) {
                console.error(`[Metrics API] ${source.id}:`, error);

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
