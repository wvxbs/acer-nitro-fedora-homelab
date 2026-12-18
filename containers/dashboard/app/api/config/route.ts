
import type {
    DashboardConfig,
    DashboardService,
    TimeMachineVolumeConfig,
} from "@/types/layout";

import { headers } from "next/headers";

function env(name: string, fallback = ""): string {
    return process.env[name]?.trim() || fallback;
}

function serviceUrl(
    override: string,
    protocol: string,
    portKey: string,
    fallbackPort: string,
    host: string,
): string {
    return (
        env(override) ||
        `${protocol}://${host}:${env(portKey, fallbackPort)}`
    );
}

function timeMachineVolume(
    index: 1 | 2,
    hostId: string,
): TimeMachineVolumeConfig {
    const suffix = String(index);
    const defaultId = `backup-${index}`;

    return {
        hostId,
        id: env(`NITRO_TIME_MACHINE_ID_${suffix}`, defaultId),
        name: env(
            `NITRO_TIME_MACHINE_NAME_${suffix}`,
            `Computer ${index === 1 ? "A" : "B"}`,
        ),
        description: env(
            `NITRO_TIME_MACHINE_DESCRIPTION_${suffix}`,
            `Computer ${index === 1 ? "A" : "B"} backup`,
        ),
        path: env(
            `NITRO_TIME_MACHINE_PATH_${suffix}`,
            `/srv/backups/time-machine/${defaultId}`,
        ),
    };
}

export async function GET() {
    await headers();

    const host = env("LAN_IP", "192.0.2.10");

    const services: DashboardService[] = [
        {
            name: "Jellyfin",
            url: serviceUrl(
                "DASHBOARD_JELLYFIN_URL",
                "http",
                "JELLYFIN_PORT",
                "8096",
                host,
            ),
            desc: "Filmes e séries.",
            tags: ["media"],
        },
        {
            name: "Transmission",
            url: serviceUrl(
                "DASHBOARD_TRANSMISSION_URL",
                "http",
                "TRANSMISSION_PORT",
                "9091",
                host,
            ),
            desc: "Gerenciador de Torrents.",
            tags: ["media"],
        },
        {
            name: "Home Assistant",
            url: serviceUrl(
                "DASHBOARD_HOME_ASSISTANT_URL",
                "http",
                "HOME_ASSISTANT_PORT",
                "8123",
                host,
            ),
            desc: "Gerenciador de IoT.",
            tags: ["iot"],
        },
        {
            name: "go2rtc",
            url: serviceUrl(
                "DASHBOARD_GO2RTC_URL",
                "http",
                "GO2RTC_PORT",
                "1984",
                host,
            ),
            desc: "Câmeras.",
            tags: ["iot"],
        },
        {
            name: "Cockpit",
            url: serviceUrl(
                "DASHBOARD_COCKPIT_URL",
                "https",
                "COCKPIT_PORT",
                "9090",
                host,
            ),
            desc: "Painel do Fedora Server.",
            tags: ["ops"],
        },
        {
            name: "Portainer",
            url: serviceUrl(
                "DASHBOARD_PORTAINER_URL",
                "https",
                "PORTAINER_PORT",
                "9443",
                host,
            ),
            desc: "Administração de Containers.",
            tags: ["ops"],
        },
        {
            name: "Adguard Home",
            url: serviceUrl(
                "DASHBOARD_ADGUARD_URL",
                "http",
                "ADGUARD_PORT",
                "3001",
                host,
            ),
            desc: "Bloqueador de Anúncios.",
            tags: ["ops"],
        },
    ];

    const share = env("FILE_DROP_SHARE", "Drop");

    const nitroHostId = env(
        "HOST_METRICS_NAME",
        "nitro-homelab",
    );

    const config: DashboardConfig = {
        services,

        samba: {
            url: env(
                "FILE_DROP_SMB_URL",
                `smb://${host}/${share}`,
            ),
            windowsPath: env(
                "FILE_DROP_WINDOWS_PATH",
                `\\\\${host}\\${share}`,
            ),
        },

        timeMachineVolumes: [
            timeMachineVolume(1, nitroHostId),
            timeMachineVolume(2, nitroHostId),
        ],
    };

    return Response.json(config, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}