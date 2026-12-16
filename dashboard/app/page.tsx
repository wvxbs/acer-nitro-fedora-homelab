import LinkCard from "@/components/ui/LinkCard";
import FileDrop from "@/components/ui/FileDrop";
import services from "@/public/services.json";
import CardContainer from "@/components/layout/CardContainer";

type Service = {
    name: string;
    url: string;
    desc?: string;
    tags: string[];
};

export default function Home() {
    const itens: Service[] = services;

    return (
        <>
            <CardContainer page="home">
                {itens.map((service) => (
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