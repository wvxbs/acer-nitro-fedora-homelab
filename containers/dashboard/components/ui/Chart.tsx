
"use client";

import { useState } from "react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { ChartProps, ChartSeries } from "@/types/metrics";

interface Sample {
    values: Record<string, number | null>;
}

const CHART_WIDTH = 640;
const CHART_HEIGHT = 220;

const PLOT = {
    left: 58,
    right: 624,
    top: 14,
    bottom: 174,
};

const DEFAULT_FORMAT = (value: number) => value.toFixed(1);

function collectSample(series: ChartSeries[]): Sample {
    const values: Record<string, number | null> = {};

    for (const item of series) {
        values[item.id] =
            item.value != null && Number.isFinite(item.value)
                ? item.value
                : null;
    }

    return { values };
}

export default function Chart({
    series,
    formatValue = DEFAULT_FORMAT,
    maxPoints = 60,
    title,
}: ChartProps) {
    const [history, setHistory] = useState<{
        prevSeries: ChartSeries[];
        samples: Sample[];
    }>(() => ({
        prevSeries: series,
        samples: [collectSample(series)],
    }));

    if (history.prevSeries !== series) {
        const nextSamples = [
            ...history.samples,
            collectSample(series),
        ].slice(-Math.max(2, maxPoints));

        setHistory({
            prevSeries: series,
            samples: nextSamples,
        });
    }

    const { t, format } = useLanguage();
    const { samples } = history;

    const validValues = samples.flatMap((sample) =>
        series
            .map((item) => sample.values[item.id])
            .filter((value): value is number => value != null),
    );

    const dataMax = Math.max(0, ...validValues);
    const scaleMax = dataMax > 0 ? dataMax * 1.1 : 1;

    const plotWidth = PLOT.right - PLOT.left;
    const plotHeight = PLOT.bottom - PLOT.top;

    function getX(index: number) {
        if (samples.length <= 1) {
            return PLOT.right;
        }

        return PLOT.left + (index / (samples.length - 1)) * plotWidth;
    }

    function getY(value: number) {
        return PLOT.bottom - (value / scaleMax) * plotHeight;
    }

    function getPoints(id: string) {
        return samples
            .map((sample, index) => {
                const value = sample.values[id];

                if (value == null) return null;

                return `${getX(index)},${getY(value)}`;
            })
            .filter((point): point is string => point !== null)
            .join(" ");
    }

    const hasData = validValues.length > 0;

    return (
        <section className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">
                    {title ?? t.chart.title}
                </h3>

                <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {series.map((item) => (
                        <div
                            key={item.id}
                            className="flex items-center gap-2 text-xs text-neutral-500"
                        >
                            <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: item.color }}
                            />
                            {item.label}
                        </div>
                    ))}
                </div>
            </div>

            {!hasData ? (
                <div className="flex h-48 items-center justify-center text-sm text-neutral-500">
                    {t.chart.waiting}
                </div>
            ) : (
                <div className="w-full">
                    <svg
                        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                        className="block h-auto w-full overflow-visible"
                        role="img"
                        aria-label={t.chart.ariaLabel}
                    >
                        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
                            const y =
                                PLOT.bottom - fraction * plotHeight;

                            const value = scaleMax * fraction;

                            return (
                                <g key={fraction}>
                                    <line
                                        x1={PLOT.left}
                                        x2={PLOT.right}
                                        y1={y}
                                        y2={y}
                                        stroke="currentColor"
                                        strokeOpacity="0.12"
                                        strokeDasharray="3 5"
                                    />

                                    <text
                                        x={PLOT.left - 10}
                                        y={y + 4}
                                        textAnchor="end"
                                        fill="currentColor"
                                        opacity="0.55"
                                        fontSize="11"
                                    >
                                        {formatValue(value)}
                                    </text>
                                </g>
                            );
                        })}

                        {series.map((item) => {
                            const points = getPoints(item.id);

                            if (!points) return null;

                            return (
                                <polyline
                                    key={item.id}
                                    points={points}
                                    fill="none"
                                    stroke={item.color}
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                />
                            );
                        })}
                    </svg>

                    <div className="ml-[58px] mr-1 flex justify-between text-[10px] text-neutral-500">
                        <span>
                            {samples.length >= maxPoints
                                ? format(t.chart.lastSamples, {
                                    count: maxPoints,
                                })
                                : t.chart.start}
                        </span>
                        <span>{t.chart.now}</span>
                    </div>
                </div>
            )}
        </section>
    );
}
