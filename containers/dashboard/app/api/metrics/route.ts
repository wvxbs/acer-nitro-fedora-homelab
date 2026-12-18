
import { NextResponse } from "next/server";
import type {
    HostMetrics,
    MetricsProps,
    MetricsResponse,
} from "@/types/metrics";

function getSourceName(
    sourceKey: string,
    sourceUrl: string,
): string {
    const suffix = sourceKey.replace("HOST_METRICS_URL", "");
    const nameKey = `HOST_METRICS_NAME${suffix}`;
    const configuredName = process.env[nameKey]?.trim();

    if (configuredName) {
        return configuredName;
    }

    try {
        return new URL(sourceUrl).hostname;
    } catch {
        return sourceKey;
    }
}

function isValidMetricsPayload(
    data: unknown,
): data is MetricsProps {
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

export async function GET() {
    const token = process.env.HOST_METRICS_TOKEN;

    if (!token) {
        console.error(
            "[Metrics API] HOST_METRICS_TOKEN not configured",
        );

        return NextResponse.json(
            { error: "HOST_METRICS_TOKEN not configured" },
            { status: 503 },
        );
    }

    // Descobre HOST_METRICS_URL, HOST_METRICS_URL2, URL3 etc.
    const sources = Object.entries(process.env)
        .filter(([key, value]) =>
            /^HOST_METRICS_URL\d*$/.test(key) &&
            Boolean(value?.trim()),
        )
        .map(([key, value]) => ({
            key,
            url: value!.trim(),
            order: key === "HOST_METRICS_URL"
                ? 1
                : Number(key.replace("HOST_METRICS_URL", "")),
        }))
        .sort((a, b) => a.order - b.order);

    if (!sources.length) {
        console.error(
            "[Metrics API] No metrics sources configured",
        );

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

                return {
                    ...data,
                    id: source.key,
                    name: getSourceName(source.key, source.url),
                    timeMachine: data.timeMachine ?? {},
                };
            } catch (error) {
                console.error(
                    `[Metrics API] ${source.key}:`,
                    error,
                );

                return null;
            }
        }),
    );

    const hosts = results.filter(
        (host): host is HostMetrics => host !== null,
    );

    if (!hosts.length) {
        console.error(
            `[Metrics API] All ${sources.length} sources unavailable`,
        );

        return NextResponse.json(
            { error: "All metrics sources are unavailable" },
            { status: 502 },
        );
    }

    console.info(
        `[Metrics API] ${hosts.length}/${sources.length} hosts online: ${hosts
            .map(host => host.name)
            .join(", ")}`,
    );

    const payload: MetricsResponse = { hosts };

    return NextResponse.json(payload, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}