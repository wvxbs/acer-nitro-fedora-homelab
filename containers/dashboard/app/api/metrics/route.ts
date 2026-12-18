
import { NextResponse } from "next/server";
import type { MetricsProps } from "@/types/metrics";

type ExtendedMetrics = MetricsProps & {
    timeMachine?: Record<string, {
        path?: string;
        exists?: boolean;
        bundleName?: string | null;
        bandsCount?: number | null;
        lastSyncAt?: number | null;
        lastSessionBytes?: number | null;
        lastSessionEndedAt?: number | null;
        activeSessionBytes?: number;
    }>;
};

type HostResult = {
    key: string;
    metrics: ExtendedMetrics;
};

function sum(values: (number | null | undefined)[]): number | null {
    const valid = values.filter(
        (value): value is number =>
            typeof value === "number" && Number.isFinite(value),
    );

    return valid.length
        ? valid.reduce((a, b) => a + b, 0)
        : null;
}

function average(
    values: (number | null | undefined)[],
): number | null {
    const valid = values.filter(
        (value): value is number =>
            typeof value === "number" && Number.isFinite(value),
    );

    return valid.length
        ? valid.reduce((a, b) => a + b, 0) / valid.length
        : null;
}

function weightedAverage(
    entries: {
        value: number | null | undefined;
        weight: number;
    }[],
): number | null {
    const valid = entries.filter(
        entry =>
            typeof entry.value === "number" &&
            Number.isFinite(entry.value) &&
            Number.isFinite(entry.weight) &&
            entry.weight > 0,
    );

    const totalWeight = valid.reduce(
        (total, entry) => total + entry.weight,
        0,
    );

    if (!totalWeight) return null;

    return valid.reduce(
        (total, entry) =>
            total + entry.value! * entry.weight,
        0,
    ) / totalWeight;
}

function mergeMetrics(sources: HostResult[]): ExtendedMetrics {
    const metrics = sources.map(source => source.metrics);

    const cpus = metrics.map(item => item.cpu);
    const rams = metrics.map(item => item.ram);

    const gpus = metrics
        .map(item => item.gpu)
        .filter(gpu =>
            gpu &&
            [
                gpu.utilPercent,
                gpu.temperatureC,
                gpu.powerW,
                gpu.vramUsedMiB,
                gpu.vramTotalMiB,
            ].some(value =>
                typeof value === "number" &&
                Number.isFinite(value),
            ),
        );

    // CPU
    const cpuCoreCount = cpus.map(
        cpu => Math.max(cpu.cores?.length ?? 0, 1),
    );

    let nextCoreIndex = 0;

    const cores = cpus.flatMap(cpu =>
        (cpu.cores ?? []).map(core => ({
            ...core,
            core: nextCoreIndex++,
        })),
    );

    const cpuTemperatures = cpus
        .map(cpu => cpu.temperatureC)
        .filter(
            (value): value is number =>
                typeof value === "number" &&
                Number.isFinite(value),
        );

    // Discos
    const disks: Record<string, MetricsProps["disks"][string]> = {};

    metrics.forEach((item, sourceIndex) => {
        for (const [name, disk] of Object.entries(item.disks ?? {})) {
            let key = name;

            if (Object.hasOwn(disks, key)) {
                key = `${name}-${sourceIndex + 1}`;

                let suffix = 2;

                while (Object.hasOwn(disks, key)) {
                    key = `${name}-${sourceIndex + 1}-${suffix++}`;
                }
            }

            disks[key] = disk;
        }
    });

    // Rede
    const networks = metrics.map(item => item.network);

    const interfaces = [
        ...new Set(
            networks.flatMap(item => item?.interfaces ?? []),
        ),
    ];

    const interfaceDetails = networks.flatMap(
        item => item?.interfaceDetails ?? [],
    );

    // Time Machine
    const timeMachine = Object.assign(
        {},
        ...metrics.map(item => item.timeMachine ?? {}),
    );

    // Diagnóstico do primeiro agente disponível.
    // As métricas dos demais agentes continuam sendo agregadas.
    const firstAgent = metrics.find(item => item.agent)?.agent;

    // Timestamp
    const timestamps = metrics
        .map(item => item.timestamp)
        .filter(
            (value): value is number =>
                typeof value === "number" &&
                Number.isFinite(value),
        );

    // GPU
    const gpuTemperatures = gpus
        .map(gpu => gpu.temperatureC)
        .filter(
            (value): value is number =>
                typeof value === "number" &&
                Number.isFinite(value),
        );

    const totalRamUsed = sum(rams.map(ram => ram.usedBytes));
    const totalRam = sum(rams.map(ram => ram.totalBytes));

    return {
        cpu: {
            percent: weightedAverage(
                cpus.map((cpu, index) => ({
                    value: cpu.percent,
                    weight: cpuCoreCount[index],
                })),
            ),

            temperatureC: cpuTemperatures.length
                ? Math.max(...cpuTemperatures)
                : null,

            powerW: sum(cpus.map(cpu => cpu.powerW)),

            freqMHz: weightedAverage(
                cpus.map((cpu, index) => ({
                    value: cpu.freqMHz,
                    weight: cpuCoreCount[index],
                })),
            ),

            maxFreqMHz: average(
                cpus.map(cpu => cpu.maxFreqMHz),
            ),

            loadAverage: {
                "1m": sum(
                    cpus.map(cpu => cpu.loadAverage?.["1m"]),
                ),
                "5m": sum(
                    cpus.map(cpu => cpu.loadAverage?.["5m"]),
                ),
                "15m": sum(
                    cpus.map(cpu => cpu.loadAverage?.["15m"]),
                ),
            },

            processes: sum(cpus.map(cpu => cpu.processes)),
            threads: sum(cpus.map(cpu => cpu.threads)),
            running: sum(cpus.map(cpu => cpu.running)),
            blocked: sum(cpus.map(cpu => cpu.blocked)),

            cores,
        },

        ram: {
            usedBytes: totalRamUsed,
            totalBytes: totalRam,

            percent:
                totalRamUsed != null &&
                totalRam != null &&
                totalRam > 0
                    ? (totalRamUsed / totalRam) * 100
                    : null,
        },

        gpu: {
            utilPercent: weightedAverage(
                gpus.map(gpu => ({
                    value: gpu.utilPercent,
                    weight:
                        typeof gpu.vramTotalMiB === "number" &&
                        gpu.vramTotalMiB > 0
                            ? gpu.vramTotalMiB
                            : 1,
                })),
            ),

            temperatureC: gpuTemperatures.length
                ? Math.max(...gpuTemperatures)
                : null,

            powerW: sum(gpus.map(gpu => gpu.powerW)),
            vramUsedMiB: sum(gpus.map(gpu => gpu.vramUsedMiB)),
            vramTotalMiB: sum(gpus.map(gpu => gpu.vramTotalMiB)),

            pstate:
                gpus.length === 1
                    ? gpus[0].pstate ?? null
                    : null,

            graphicsClockMHz: average(
                gpus.map(gpu => gpu.graphicsClockMHz),
            ),

            memoryClockMHz: average(
                gpus.map(gpu => gpu.memoryClockMHz),
            ),

            memoryUtilPercent: average(
                gpus.map(gpu => gpu.memoryUtilPercent),
            ),

            encoderUtilPercent: average(
                gpus.map(gpu => gpu.encoderUtilPercent),
            ),

            decoderUtilPercent: average(
                gpus.map(gpu => gpu.decoderUtilPercent),
            ),
        },

        network: {
            rxBytesPerSec: sum(
                networks.map(network => network?.rxBytesPerSec),
            ),

            txBytesPerSec: sum(
                networks.map(network => network?.txBytesPerSec),
            ),

            rxTotalBytes: sum(
                networks.map(network => network?.rxTotalBytes),
            ),

            txTotalBytes: sum(
                networks.map(network => network?.txTotalBytes),
            ),

            interfaces,
            interfaceDetails,
        },

        disks,

        timeMachine,

        agent: firstAgent,

        timestamp: timestamps.length
            ? Math.max(...timestamps)
            : null,
    };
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

    // Descobre automaticamente HOST_METRICS_URL, URL2, URL3...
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

    // Consulta todos os agentes simultaneamente.
    const results = await Promise.all(
        sources.map(async source => {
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

                const data = await response.json() as ExtendedMetrics;

                // Valida a estrutura, não os valores das métricas.
                // null é válido enquanto os coletores inicializam.
                if (
                    !data ||
                    typeof data !== "object" ||
                    !data.cpu ||
                    !data.ram ||
                    !data.network ||
                    !data.disks ||
                    typeof data.disks !== "object"
                ) {
                    console.error(
                        `[Metrics API] ${source.key}: invalid metrics payload`,
                    );

                    return null;
                }

                return {
                    key: source.key,
                    metrics: data,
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

    const onlineSources = results.filter(
        (result): result is HostResult => result !== null,
    );

    if (!onlineSources.length) {
        console.error(
            `[Metrics API] All ${sources.length} sources unavailable`,
        );

        return NextResponse.json(
            { error: "All metrics sources are unavailable" },
            { status: 502 },
        );
    }

    console.info(
        `[Metrics API] ${onlineSources.length}/${sources.length} sources online`,
    );

    return NextResponse.json(
        mergeMetrics(onlineSources),
        {
            headers: {
                "Cache-Control": "no-store",
            },
        },
    );
}