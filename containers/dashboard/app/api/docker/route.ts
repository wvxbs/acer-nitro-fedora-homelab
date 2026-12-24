import { connection, NextResponse } from "next/server";
import { request } from "node:http";
import { connect } from "node:net";

import type {
    ContainerHealth,
    DockerMetricsResponse,
    MinecraftMetrics,
} from "@/types/layout";

function dockerRequest<T>(path: string): Promise<T> {
    return new Promise((resolve, reject) => {
        const req = request({
            socketPath: "/var/run/docker.sock",
            path,
            method: "GET",
            headers: { Accept: "application/json" },
        }, response => {
            let body = "";
            response.setEncoding("utf8");
            response.on("data", chunk => { body += chunk; });
            response.on("end", () => {
                if ((response.statusCode ?? 500) >= 400) {
                    reject(new Error(`Docker API HTTP ${response.statusCode}`));
                    return;
                }

                try {
                    resolve(JSON.parse(body) as T);
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on("error", reject);
        req.end();
    });
}

interface DockerContainer {
    Id: string;
    Names?: string[];
    State?: string;
    Status?: string;
}

interface DockerInspect {
    State?: { Status?: string; Health?: { Status?: string } };
}

interface DockerStats {
    cpu_stats?: { cpu_usage?: { total_usage?: number }; system_cpu_usage?: number; online_cpus?: number };
    precpu_stats?: { cpu_usage?: { total_usage?: number }; system_cpu_usage?: number };
    memory_stats?: { usage?: number; limit?: number };
}

function cpuPercent(stats: DockerStats): number | null {
    const cpu = stats.cpu_stats;
    const previous = stats.precpu_stats;
    const cpuDelta = (cpu?.cpu_usage?.total_usage ?? 0) - (previous?.cpu_usage?.total_usage ?? 0);
    const systemDelta = (cpu?.system_cpu_usage ?? 0) - (previous?.system_cpu_usage ?? 0);
    if (cpuDelta <= 0 || systemDelta <= 0) return null;
    return Number((cpuDelta / systemDelta * (cpu?.online_cpus ?? 1) * 100).toFixed(1));
}

function rconCommand(command: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const socket = connect({
            host: process.env.MINECRAFT_RCON_HOST ?? "host.docker.internal",
            port: Number(process.env.MINECRAFT_RCON_PORT ?? 25575),
        });
        let buffer = Buffer.alloc(0);
        let authenticated = false;
        let settled = false;
        const finish = (error?: Error, value = "") => {
            if (settled) return;
            settled = true;
            socket.destroy();
            if (error) {
                reject(error);
            } else {
                resolve(value);
            }
        };
        const packet = (id: number, type: number, body: string) => {
            const payload = Buffer.from(body + "\0\0", "utf8");
            const data = Buffer.alloc(4 + 4 + 4 + payload.length);
            data.writeInt32LE(4 + 4 + payload.length, 0);
            data.writeInt32LE(id, 4);
            data.writeInt32LE(type, 8);
            payload.copy(data, 12);
            socket.write(data);
        };
        socket.setTimeout(1500, () => finish(new Error("RCON timeout")));
        socket.on("connect", () => packet(1, 3, process.env.MINECRAFT_JAVA_RCON_PASSWORD ?? ""));
        socket.on("data", chunk => {
            buffer = Buffer.concat([buffer, chunk]);
            while (buffer.length >= 4) {
                const length = buffer.readInt32LE(0);
                if (buffer.length < length + 4) return;
                const body = buffer.subarray(4, length + 4);
                buffer = buffer.subarray(length + 4);
                const id = body.readInt32LE(0);
                const text = body.subarray(8, body.length - 2).toString("utf8");
                if (!authenticated) {
                    if (id === -1) return finish(new Error("RCON authentication failed"));
                    authenticated = true;
                    packet(2, 2, command);
                } else {
                    finish(undefined, text);
                }
            }
        });
        socket.on("error", finish);
    });
}

async function minecraftRcon() {
    try {
        const [list, tps] = await Promise.all([
            rconCommand("list"),
            rconCommand("tps").catch(() => ""),
        ]);
        const count = list.match(/There are (\d+) of a max of (\d+)/i);
        const names = list.split(":").slice(1).join(":").trim();
        const tpsMatch = tps.match(/1m[^:]*:\s*([\d.]+)/i) ?? tps.match(/TPS[^\d]*([\d.]+)/i);
        return {
            playersOnline: count ? Number(count[1]) : null,
            maxPlayers: count ? Number(count[2]) : null,
            playerNames: names ? names.split(",").map(name => name.trim()).filter(Boolean) : [],
            tps: tpsMatch ? Number(tpsMatch[1]) : null,
        };
    } catch {
        return { playersOnline: null, maxPlayers: null, playerNames: [], tps: null };
    }
}

async function inspect(container: DockerContainer): Promise<[string, ContainerHealth]> {
    const name = (container.Names?.[0] ?? container.Id).replace(/^\//, "");
    try {
        const data = await dockerRequest<DockerInspect>(`/containers/${container.Id}/json`);
        return [name, {
            state: data.State?.Status ?? container.State ?? "unknown",
            status: container.Status ?? "",
            health: data.State?.Health?.Status ?? null,
        }];
    } catch {
        return [name, {
            state: container.State ?? "unknown",
            status: container.Status ?? "",
            health: null,
        }];
    }
}

export async function GET() {
    await connection();

    try {
        const containers = await dockerRequest<DockerContainer[]>("/containers/json?all=true");
        const entries = await Promise.all(containers.map(inspect));
        const byName = Object.fromEntries(entries);
        const minecraftContainer = containers.find(container =>
            (container.Names ?? []).some(name => name.replace(/^\//, "") === "minecraft-java"),
        );

        let minecraft: MinecraftMetrics | null = null;
        if (minecraftContainer) {
            const base = byName.minecraftJava ?? byName["minecraft-java"];
            try {
                const stats = await dockerRequest<DockerStats>(
                    `/containers/${minecraftContainer.Id}/stats?stream=false`,
                );
                minecraft = {
                    ...(base ?? { state: minecraftContainer.State ?? "unknown", status: minecraftContainer.Status ?? "", health: null }),
                    cpuPercent: cpuPercent(stats),
                    memoryUsageBytes: stats.memory_stats?.usage ?? null,
                    memoryLimitBytes: stats.memory_stats?.limit ?? null,
                    ...(await minecraftRcon()),
                };
            } catch {
                minecraft = {
                    ...(base ?? { state: minecraftContainer.State ?? "unknown", status: minecraftContainer.Status ?? "", health: null }),
                    cpuPercent: null,
                    memoryUsageBytes: null,
                    memoryLimitBytes: null,
                    ...(await minecraftRcon()),
                };
            }
        }

        return NextResponse.json({ containers: byName, minecraft } satisfies DockerMetricsResponse);
    } catch (error) {
        console.error("[Docker API]", error);
        return NextResponse.json({ containers: {}, minecraft: null } satisfies DockerMetricsResponse);
    }
}
