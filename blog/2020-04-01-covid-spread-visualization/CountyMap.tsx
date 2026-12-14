"use client";

import { useEffect, useState } from "react";
import styles from "./styles.module.css";

type County = {
    name: string;
    x: number;
    y: number;
    outline: string;
    counts: [number, number][];
};

type Props = { counties: County[]; maxCases: number; dates: string[] };

export default function CountyMap({ counties, maxCases, dates }: Props) {
    const [day, setDay] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [hover, setHover] = useState<County | null>(null);
    const last = dates.length - 1;
    const radius = (count: number) => 28 * Math.sqrt(count / maxCases);
    const [cases, deaths] = hover?.counts[day] ?? [0, 0];

    useEffect(() => {
        if (!playing || day === last) return;
        const timer = setTimeout(() => setDay(day + 1), 605);
        return () => clearTimeout(timer);
    }, [playing, day, last]);

    // Touch pointers leave immediately after a tap, so keep the last tapped
    // county visible until the next tap. Mouse hover still clears on exit.
    function interaction(county: County) {
        return {
            onPointerEnter: (event: React.PointerEvent) => {
                if (event.pointerType !== "touch") setHover(county);
            },
            onPointerLeave: (event: React.PointerEvent) => {
                if (event.pointerType !== "touch") setHover(null);
            },
            onPointerDown: (event: React.PointerEvent) => {
                if (event.pointerType === "touch") {
                    event.stopPropagation();
                    setHover(hover === county ? null : county);
                }
            },
        };
    }
    return (
        <div className={styles.wrapper} onPointerDown={() => setHover(null)}>
            <svg
                viewBox="-10 8 440 364"
                aria-label={`South Carolina cases and deaths by county, ${dates[day]}, 2020`}
                className={day === 0 ? undefined : styles.animate}
            >
                {counties.map((c) => (
                    <path
                        key={c.name}
                        d={c.outline}
                        className={styles.county}
                        fill={c.counts[day][0] ? "gray" : "#00a000"}
                        {...interaction(c)}
                    />
                ))}
                {counties.map((c) => {
                    const [positive, fatal] = c.counts[day];
                    return (
                        <g
                            key={c.name}
                            transform={`translate(${c.x},${c.y})`}
                            className={styles.bubbles}
                            {...interaction(c)}
                        >
                            <circle
                                className={styles.cases}
                                r={radius(positive)}
                            />
                            <circle fill="black" r={radius(fatal)} />
                        </g>
                    );
                })}
                <g className={styles.legend} transform="translate(60,200)">
                    <rect x="-39" y="-15" width="78" height="30" rx="10" />
                    <text>{dates[day]}</text>
                    <g fill="white">
                        <circle cx="-31" cy="49" r="28" fill="#aa1111" />
                        <text x="-31" y="49">
                            Cases
                        </text>
                        <circle cx="31" cy="49" r="28" fill="black" />
                        <text x="31" y="49">
                            Deaths
                        </text>
                    </g>
                    <g className={styles.sizes} transform="translate(0,141)">
                        {[
                            maxCases,
                            Math.floor(maxCases / 2),
                            Math.floor(maxCases / 4),
                        ].map((n) => {
                            const r = radius(n);
                            return (
                                <g key={n}>
                                    <circle cy={-r} r={r} />
                                    <text y={-2 * r + 10}>{n}</text>
                                </g>
                            );
                        })}
                    </g>
                </g>
            </svg>
            <div className={styles.controls}>
                <button
                    type="button"
                    onClick={() => {
                        if (day === last) setDay(0);
                        setPlaying(true);
                    }}
                >
                    Play
                </button>
                <button type="button" onClick={() => setPlaying(false)}>
                    Stop
                </button>
            </div>
            {hover && (
                <div
                    className={styles.tooltip}
                    style={{
                        left: `${Math.max(22, Math.min(78, ((hover.x + 10) / 440) * 100))}%`,
                        top: `${((hover.y - 8) / 364) * 100}%`,
                    }}
                >
                    <strong>{hover.name}</strong>
                    <br />
                    {cases} {cases === 1 ? "case" : "cases"}
                    <br />
                    {deaths} {deaths === 1 ? "death" : "deaths"}
                </div>
            )}
        </div>
    );
}
