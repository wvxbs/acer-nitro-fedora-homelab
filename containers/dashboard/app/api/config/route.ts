import { connection } from "next/server";
import { readFile, stat } from "node:fs/promises";

import type {
    DashboardConfig,
    DashboardService,
    TimeMachineVolumeConfig,
} from "@/types/layout";

interface AppConfig {
    dashboard?: {
        services?: Array<DashboardService & { description?: string }>;
        samba?: DashboardConfig["samba"];
        storage?: DashboardConfig["storage"];
    };
    timeMachine?: TimeMachineVolumeConfig[];
}

async function readConfig(): Promise<AppConfig> {
    const configuredPath = process.env.HOMELAB_CONFIG_FILE ?? "/etc/homelab/config.json";
    const path = await stat(configuredPath)
        .then(info => info.isFile() ? configuredPath : "/etc/homelab/config.example.json")
        .catch(() => "/etc/homelab/config.example.json");

    return JSON.parse(await readFile(path, "utf8")) as AppConfig;
}

export async function GET() {
    // Aguarda uma requisição real antes de acessar variáveis de runtime.
    await connection();

    const source = await readConfig();
    const config: DashboardConfig = {
        services: (source.dashboard?.services ?? []).map(service => ({
            name: service.name,
            url: service.url,
            desc: service.desc ?? service.description ?? "",
            tags: service.tags ?? [],
            container: service.container,
        })),
        samba: source.dashboard?.samba ?? { url: "", windowsPath: "" },
        storage: source.dashboard?.storage ?? [],
        timeMachineVolumes: source.timeMachine ?? [],
    };

    return Response.json(config, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}
