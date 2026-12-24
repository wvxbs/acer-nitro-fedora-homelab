import { connection, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";

import type { DashboardService, ServiceMetrics } from "@/types/layout";

interface TokenConfig {
    token?: string;
    username?: string;
    password?: string;
}

interface AppConfig {
    dashboard?: { services?: Array<DashboardService & { description?: string }> };
}

async function readConfig(): Promise<AppConfig> {
    const configuredPath = process.env.HOMELAB_CONFIG_FILE ?? "/etc/homelab/config.json";
    const path = await stat(configuredPath)
        .then(info => info.isFile() ? configuredPath : "/etc/homelab/config.example.json")
        .catch(() => "/etc/homelab/config.example.json");

    return JSON.parse(await readFile(path, "utf8")) as AppConfig;
}

function tokenConfig(service: DashboardService): TokenConfig | null {
    try {
        const raw = (process.env.SERVICE_METRICS_TOKENS ?? "{}").trim();
        const normalized = raw
            .replace(/^SERVICE_METRICS_TOKENS=/, "")
            .trim();
        const json = normalized.length >= 2 &&
            ((normalized.startsWith("'") && normalized.endsWith("'")) ||
                (normalized.startsWith('"') && normalized.endsWith('"')))
            ? normalized.slice(1, -1)
            : normalized;
        const configured = JSON.parse(json || "{}");
        const value = configured[service.name] ?? configured[service.container ?? ""];

        if (typeof value === "string" && value) return { token: value };
        if (value && typeof value === "object") return value as TokenConfig;
    } catch {
        // Token map is optional; public metrics remain available.
    }

    return null;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T | null> {
    try {
        const response = await fetch(url, {
            ...init,
            cache: "no-store",
            signal: AbortSignal.timeout(2500),
        });
        if (!response.ok) return null;
        return await response.json() as T;
    } catch {
        return null;
    }
}

function result(service: DashboardService, points: ServiceMetrics["points"]): ServiceMetrics {
    return {
        id: service.container ?? service.name,
        name: service.name,
        points,
    };
}

async function jellyfin(service: DashboardService, auth: TokenConfig | null) {
    const base = service.url.replace(/\/$/, "");
    if (auth?.token) {
        const sessions = await requestJson<Array<{ UserName?: string; IsPlaying?: boolean }>>(`${base}/Sessions`, {
            headers: { "X-Emby-Token": auth.token },
        });
        if (sessions) {
            return result(service, [
                { label: "Sessões", value: sessions.length },
                { label: "Reproduzindo", value: sessions.filter(session => session.IsPlaying).length },
                { label: "Usuários", value: new Set(sessions.map(session => session.UserName).filter(Boolean)).size },
            ]);
        }
    }

    const info = await requestJson<{ ServerName?: string; Version?: string }>(`${base}/System/Info/Public`);
    return info ? result(service, [
        { label: "Servidor", value: info.ServerName ?? service.name },
        { label: "Versão", value: info.Version ?? "—" },
    ]) : null;
}

async function go2rtc(service: DashboardService) {
    const streams = await requestJson<Record<string, unknown>>(`${service.url.replace(/\/$/, "")}/api/streams`);
    if (!streams) return null;
    const entries: unknown[] = Object.values(streams);
    const consumers = entries.reduce<number>((total, stream) => {
        if (!stream || typeof stream !== "object") return total;
        const value = (stream as { consumers?: unknown[] }).consumers;
        return total + (Array.isArray(value) ? value.length : 0);
    }, 0);
    return result(service, [
        { label: "Streams", value: entries.length },
        { label: "Clientes", value: consumers },
    ]);
}

async function homeAssistant(service: DashboardService, auth: TokenConfig | null) {
    if (!auth?.token) return null;
    const states = await requestJson<Array<{ state?: string; entity_id?: string }>>(`${service.url.replace(/\/$/, "")}/api/states`, {
        headers: { Authorization: `Bearer ${auth.token}` },
    });
    if (!states) return null;
    return result(service, [
        { label: "Entidades", value: states.length },
        { label: "Indisponíveis", value: states.filter(item => item.state === "unavailable").length },
        { label: "Automações", value: states.filter(item => item.entity_id?.startsWith("automation.")).length },
    ]);
}

async function transmission(service: DashboardService, auth: TokenConfig | null) {
    const endpoint = `${service.url.replace(/\/$/, "")}/transmission/rpc`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth?.username || auth?.password) {
        headers.Authorization = `Basic ${Buffer.from(`${auth.username ?? ""}:${auth.password ?? ""}`).toString("base64")}`;
    }

    async function rpc(method: string, argumentsValue?: Record<string, unknown>) {
        const body = JSON.stringify({ method, arguments: argumentsValue });
        let response = await fetch(endpoint, {
            method: "POST",
            headers,
            body,
            cache: "no-store",
            signal: AbortSignal.timeout(2500),
        });
        if (response.status === 409) {
            const sessionId = response.headers.get("x-transmission-session-id");
            if (!sessionId) return null;
            response = await fetch(endpoint, {
                method: "POST",
                headers: { ...headers, "X-Transmission-Session-Id": sessionId },
                body,
                cache: "no-store",
                signal: AbortSignal.timeout(2500),
            });
        }
        if (!response.ok) return null;
        const data = await response.json() as { arguments?: Record<string, unknown> };
        return data.arguments ?? null;
    }

    const torrents = await rpc("torrent-get", { fields: ["status", "rateDownload", "rateUpload"] });
    const list = Array.isArray(torrents?.torrents) ? torrents.torrents as Array<Record<string, unknown>> : null;
    if (!list) return null;
    const downloading = list.filter(torrent => torrent.status === 4).length;
    const seeding = list.filter(torrent => torrent.status === 6).length;
    return result(service, [
        { label: "Torrents", value: list.length },
        { label: "Baixando", value: downloading },
        { label: "Semeando", value: seeding },
        { label: "Download", value: `${(list.reduce((total, torrent) => total + Number(torrent.rateDownload ?? 0), 0) / 1024).toFixed(1)} KiB/s` },
        { label: "Upload", value: `${(list.reduce((total, torrent) => total + Number(torrent.rateUpload ?? 0), 0) / 1024).toFixed(1)} KiB/s` },
    ]);
}

async function adGuard(service: DashboardService, auth: TokenConfig | null) {
    const headers: Record<string, string> = {};
    if (auth?.username || auth?.password) {
        headers.Authorization = `Basic ${Buffer.from(`${auth.username ?? ""}:${auth.password ?? ""}`).toString("base64")}`;
    } else if (auth?.token) {
        headers.Authorization = `Bearer ${auth.token}`;
    } else {
        return null;
    }
    const stats = await requestJson<{ num_dns_queries?: number; num_blocked_filtering?: number }>(`${service.url.replace(/\/$/, "")}/control/stats`, { headers });
    if (!stats) return null;
    return result(service, [
        { label: "Consultas DNS", value: stats.num_dns_queries ?? 0 },
        { label: "Bloqueios", value: stats.num_blocked_filtering ?? 0 },
    ]);
}

async function portainer(service: DashboardService, auth: TokenConfig | null) {
    if (!auth?.token) return null;
    const endpoints = await requestJson<Array<{ Status?: number }>>(`${service.url.replace(/\/$/, "")}/api/endpoints`, {
        headers: { "X-API-Key": auth.token, Authorization: `Bearer ${auth.token}` },
    });
    if (!endpoints) return null;
    return result(service, [
        { label: "Endpoints", value: endpoints.length },
        { label: "Online", value: endpoints.filter(endpoint => endpoint.Status === 1).length },
    ]);
}

async function metricsFor(service: DashboardService): Promise<ServiceMetrics | null> {
    const auth = tokenConfig(service);
    switch (service.name.toLowerCase()) {
        case "jellyfin": return jellyfin(service, auth);
        case "transmission": return transmission(service, auth);
        case "go2rtc": return go2rtc(service);
        case "home assistant": return homeAssistant(service, auth);
        case "adguard home": return adGuard(service, auth);
        case "portainer": return portainer(service, auth);
        default: return null;
    }
}

export async function GET() {
    await connection();
    try {
        const config = await readConfig();
        const services = (await Promise.all((config.dashboard?.services ?? []).map(metricsFor)))
            .filter((metric): metric is ServiceMetrics => metric != null);
        return NextResponse.json({ services });
    } catch (error) {
        console.error("[Service metrics API]", error);
        return NextResponse.json({ services: [] });
    }
}
