import {MetricValueProps} from "@/types/metrics";

export default function Metric({label, value, children}: MetricValueProps) {
    return (
        <div className="flex flex-col">
            <span className="text-xs font-normal text-gray-500 dark:text-gray-400 mb-0.5">
                {label}
            </span>
            <span>{value}</span>
            {children}
        </div>
    );
}