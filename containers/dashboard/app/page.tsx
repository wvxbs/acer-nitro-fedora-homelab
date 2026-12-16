"use client";

import LinkCard from "@/components/ui/LinkCard";
import FileDrop from "@/components/ui/FileDrop";
import CardContainer from "@/components/layout/CardContainer";
import { useDashboardConfig } from "@/contexts/DashboardConfigContext";

export default function Home() {
    const config = useDashboardConfig();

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
                    />
                ))}
                <FileDrop id="file-drop" />
            </CardContainer>
        </>
    );
}
