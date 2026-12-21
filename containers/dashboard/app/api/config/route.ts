import type {
    DashboardConfig,
    DashboardService,
    TimeMachineVolumeConfig,
} from "@/types/layout";

// A configuração depende das variáveis disponíveis em runtime.
// Impede a pré-renderização durante o build da imagem.
export const dynamic = "force-dynamic";
export const revalidate = 0;

const SERVICE_PREFIX = "DASHBOARD_SERVICE_";

const SERVICE_PROPERTIES = [
    "_DESCRIPTION",
    "_NAME",
    "_TAGS",
    "_URL",
] as const;

function getEnvironmentGroups(
    prefix: string,
    properties: readonly string[],
): Map<string, Record<string, string>> {
    const groups = new Map<string, Record<string, string>>();

    for (const [key, rawValue] of Object.entries(process.env)) {
        if (!key.startsWith(prefix) || !rawValue?.trim()) {
            continue;
        }

        const remaining = key.slice(prefix.length);

        const property = properties.find(suffix =>
            remaining.endsWith(suffix),
        );

        if (!property) continue;

        const id = remaining.slice(0, -property.length);

        if (!id) continue;

        const propertyName = property
            .slice(1)
            .toLowerCase();

        if (!groups.has(id)) {
            groups.set(id, {});
        }

        groups.get(id)![propertyName] = rawValue.trim();
    }

    return groups;
}

function getServices(): DashboardService[] {
    const groups = getEnvironmentGroups(
        SERVICE_PREFIX,
        SERVICE_PROPERTIES,
    );

    return Array.from(groups.entries())
        .map(([id, config]) => ({
            id,
            config,
        }))
        .filter(({ config }) => Boolean(config.url))
        .map(({ id, config }) => ({
            name: config.name || id,
            url: config.url,
            desc: config.description || "",
            tags: config.tags
                ? config.tags
                    .split(",")
                    .map(tag => tag.trim())
                    .filter(Boolean)
                : [],
        }));
}

function getTimeMachineVolumes(): TimeMachineVolumeConfig[] {
    const volumes = new Map<number, TimeMachineVolumeConfig>();

    const pattern =
        /^TIME_MACHINE_VOLUME_(\d+)_(ID|NAME|DESCRIPTION|PATH|HOST_ID)$/;

    for (const [key, rawValue] of Object.entries(process.env)) {
        if (!rawValue?.trim()) continue;

        const match = key.match(pattern);

        if (!match) continue;

        const index = Number(match[1]);
        const property = match[2];

        if (!volumes.has(index)) {
            volumes.set(index, {
                id: "",
                name: "",
                description: "",
                path: "",
                hostId: "",
            });
        }

        const volume = volumes.get(index)!;
        const value = rawValue.trim();

        switch (property) {
            case "ID":
                volume.id = value;
                break;

            case "NAME":
                volume.name = value;
                break;

            case "DESCRIPTION":
                volume.description = value;
                break;

            case "PATH":
                volume.path = value;
                break;

            case "HOST_ID":
                volume.hostId = value;
                break;
        }
    }

    return Array.from(volumes.entries())
        .sort(([a], [b]) => a - b)
        .map(([, volume]) => volume)
        .filter(volume => Boolean(volume.id));
}

export async function GET() {
    const config: DashboardConfig = {
        services: getServices(),

        samba: {
            url: process.env.FILE_DROP_SMB_URL?.trim() ?? "",
            windowsPath:
                process.env.FILE_DROP_WINDOWS_PATH?.trim() ?? "",
        },

        timeMachineVolumes: getTimeMachineVolumes(),
    };

    return Response.json(config, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}