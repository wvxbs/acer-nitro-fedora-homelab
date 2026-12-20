import { NextResponse } from "next/server";

import type {
    HostMetrics,
    MetricsProps,
    MetricsResponse,
    TimeMachineVolumeInfo,
} from "@/types/metrics";

export const dynamic = "force-dynamic";

interface MetricsSource {
    key: string;
    url: string;
    id: string;
    name: string;
}

interface TimeMachineVolume {
    index: number;
    id: string;
    hostId: string;
}

function getSources(): MetricsSource[] {
    return Object.entries(process.env)
        .filter(([key]) => /^HOST_METRICS_URL\d*$/.test(key))
        .map(([key, value]) => {
            const suffix = key.replace("HOST_METRICS_URL", "");
            const name = process.env[`HOST_METRICS_NAME${suffix}`]!.trim();

            return {
                key,
                url: value!.trim(),
                id: name,
                name,
            };
        })
        .sort((a, b) => {
            const orderA = Number(a.key.replace("HOST_METRICS_URL", "") || 1);
            const orderB = Number(b.key.replace("HOST_METRICS_URL", "") || 1);

            return orderA - orderB;
        });
}

function getTimeMachineVolumes(): TimeMachineVolume[] {
    return Object.keys(process.env)
        .filter(key => /^TIME_MACHINE_VOLUME_\d+_ID$/.test(key))
        .map(key => {
            const index = Number(
                key.match(/^TIME_MACHINE_VOLUME_(\d+)_ID$/)![1],
            );

            const prefix = `TIME_MACHINE_VOLUME_${index}`;

            return {
                index,
                id: process.env[`${prefix}_ID`]!.trim(),
                hostId: process.env[`${prefix}_HOST_ID`]!.trim(),
            };
        })
        .sort((a, b) => a.index - b.index);
}

function isValidMetricsPayload(data: unknown): data is MetricsProps {
    if (!data || typeof data !== "object") {
        return false;
    }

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
    hostId: string,
    configuredVolumes: TimeMachineVolume[],
): Record<string, TimeMachineVolumeInfo> {
    const received = data.timeMachine ?? {};

    const hostVolumes = configuredVolumes.filter(
        volume => volume.hostId === hostId,
    );

    const receivedVolumes = Object.entries(received)
        .filter(([agentId]) => /^backup-\d+$/.test(agentId))
        .sort((a, b) => {
            const indexA = Number(a[0].replace("backup-", ""));
            const indexB = Number(b[0].replace("backup-", ""));

            return indexA - indexB;
        });

    const normalized: Record<string, TimeMachineVolumeInfo> = {};

    receivedVolumes.forEach(([agentId, volume]) => {
        const index = Number(agentId.replace("backup-", "")) - 1;
        const configuredVolume = hostVolumes[index];

        if (!configuredVolume) {
            return;
        }

        normalized[configuredVolume.id] = volume;
    });

    return normalized;
}

export async function GET() {
    const token = process.env.HOST_METRICS_TOKEN!.trim();

    const sources = getSources();
    const configuredVolumes = getTimeMachineVolumes();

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

                const timeMachine = normalizeTimeMachine(
                    data,
                    source.id,
                    configuredVolumes,
                );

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