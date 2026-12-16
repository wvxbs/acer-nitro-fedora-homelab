import {ContainerProps} from "@/types/layout";

export default function ColorContainer({ children }: ContainerProps) {
    return (
        <div className="flex flex-wrap gap-3">
            {children}
        </div>
    )
}