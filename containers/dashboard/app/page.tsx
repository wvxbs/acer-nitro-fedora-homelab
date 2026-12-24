"use client";

import LinkCard from "@/components/ui/LinkCard";
import StorageCard from "@/components/ui/StorageCard";
import MinecraftCard from "@/components/ui/MinecraftCard";
import CardContainer from "@/components/layout/CardContainer";
import { useDashboardConfig } from "@/contexts/DashboardConfigContext";
import { useEffect, useState } from "react";
import type { DockerMetricsResponse } from "@/types/layout";

export default function Home() {
    const config = useDashboardConfig();
    const [docker, setDocker] = useState<DockerMetricsResponse>({ containers: {}, minecraft: null });

    useEffect(() => {
        let active = true;
        async function refresh() {
            try {
                const response = await fetch("/api/docker", { cache: "no-store" });
                if (active && response.ok) setDocker(await response.json() as DockerMetricsResponse);
            } catch {
                // O card continua funcional mesmo quando o socket Docker não está disponível.
            }
        }
        void refresh();
        const timer = window.setInterval(refresh, 10000);
        return () => { active = false; window.clearInterval(timer); };
    }, []);

    return (
        <>
            <CardContainer page="home">
                {config?.services.map((service) => (
                    <LinkCard
                        key={service.name}
                        id={service.name}
                        title={service.name}
                        url={service.url}
                        desc={service.desc}
                        tags={service.tags}
                        health={service.container ? docker.containers[service.container] : undefined}
                    />
                ))}
                <MinecraftCard metrics={docker.minecraft} />
                {config?.storage.map(link => (
                    <StorageCard
                        key={link.id}
                        id={`storage-${link.id}`}
                        link={link}
                    />
                ))}
            </CardContainer>
        </>
    );
}
