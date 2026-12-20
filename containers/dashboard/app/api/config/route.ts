import type {
    DashboardConfig,
    DashboardService,
    TimeMachineVolumeConfig,
} from "@/types/layout";

import { headers } from "next/headers";

function serviceUrl(
    override: string,
    protocol: string,
    portKey: string,
    host: string,
): string {
    return (
        process.env[override]!.trim() ||
        `${protocol}://${host}:${process.env[portKey]!.trim()}`
    );
}

function timeMachineVolume(index: 1 | 2): TimeMachineVolumeConfig {
    const prefix = `TIME_MACHINE_VOLUME_${index}`;

    return {
        id: process.env[`${prefix}_ID`]!.trim(),
        name: process.env[`${prefix}_NAME`]!.trim(),
        description: process.env[`${prefix}_DESCRIPTION`]!.trim(),
        path: process.env[`${prefix}_PATH`]!.trim(),
        hostId: process.env[`${prefix}_HOST_ID`]!.trim(),
    };
}

export async function GET() {
    await headers();

    const host = process.env.LAN_IP!.trim();

    const services: DashboardService[] = [
        {
            name: "Jellyfin",
            url: serviceUrl("DASHBOARD_JELLYFIN_URL", "http", "JELLYFIN_PORT", host),
            desc: "Filmes e séries.",
            tags: ["media"],
        },
        {
            name: "Transmission",
            url: serviceUrl("DASHBOARD_TRANSMISSION_URL", "http", "TRANSMISSION_PORT", host),
            desc: "Gerenciador de Torrents.",
            tags: ["media"],
        },
        {
            name: "Home Assistant",
            url: serviceUrl("DASHBOARD_HOME_ASSISTANT_URL", "http", "HOME_ASSISTANT_PORT", host),
            desc: "Gerenciador de IoT.",
            tags: ["iot"],
        },
        {
            name: "go2rtc",
            url: serviceUrl("DASHBOARD_GO2RTC_URL", "http", "GO2RTC_PORT", host),
            desc: "Câmeras.",
            tags: ["iot"],
        },
        {
            name: "Cockpit",
            url: serviceUrl("DASHBOARD_COCKPIT_URL", "https", "COCKPIT_PORT", host),
            desc: "Painel do Fedora Server.",
            tags: ["ops"],
        },
        {
            name: "Portainer",
            url: serviceUrl("DASHBOARD_PORTAINER_URL", "https", "PORTAINER_PORT", host),
            desc: "Administração de Containers.",
            tags: ["ops"],
        },
        {
            name: "Adguard Home",
            url: serviceUrl("DASHBOARD_ADGUARD_URL", "http", "ADGUARD_PORT", host),
            desc: "Bloqueador de Anúncios.",
            tags: ["ops"],
        },
    ];

    const config: DashboardConfig = {
        services,

        samba: {
            url: process.env.FILE_DROP_SMB_URL!.trim(),
            windowsPath: process.env.FILE_DROP_WINDOWS_PATH!.trim(),
        },

        timeMachineVolumes: [
            timeMachineVolume(1),
            timeMachineVolume(2),
        ],
    };

    return Response.json(config, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}