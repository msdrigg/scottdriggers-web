"use client";
import { useEffect } from "react";
import * as d3 from "d3";

import styles from "./styles.module.css";

type SpeedRecord = {
    name: string;
    speed: number;
    image: string;
    description: string;
};

export default function LightSpeed() {
    useEffect(() => {
        const c = 299792458;
        const width = 500;
        const height = 350;
        const mpsToMph = 2.23694;
        const margin = { top: 10, bottom: 30, left: 10, right: 10 };

        let dataContainer: SpeedRecord[];
        let disposed = false;
        let canvas: d3.Selection<SVGGElement, unknown, HTMLElement, unknown>,
            objects: d3.Selection<
                SVGGElement,
                SpeedRecord,
                SVGGElement,
                unknown
            >,
            gX: d3.Selection<SVGGElement, unknown, HTMLElement, unknown>;

        let x = d3.scaleLog().domain([6e1, c]).range([0, width]);
        let xAxis = d3.axisBottom(x);

        let currentScale = 10;
        let currentTranslateX = 0;
        const imageRatios: Record<string, number> = {};
        let hsize = 80;
        let scaleFactor = 12;
        let objectNumber: number;

        let wrapper = d3.select(`.${styles.wrapper}`);

        let svg = wrapper
            .append("svg")
            .attr(
                "viewBox",
                "0 0 " +
                    (width + margin.left + margin.right) +
                    " " +
                    (height + margin.top + margin.bottom)
            )
            .attr("width", "100%");
        canvas = svg
            .append("g")
            .attr("id", "canvas")
            .attr("width", width)
            .attr("height", height)
            .attr(
                "transform",
                "translate(" + margin.left + "," + margin.top + ")"
            );
        let tooltip = wrapper
            .append("div")
            .attr("class", styles.tooltip)
            .style("opacity", 0);

        function updateGraph() {
            let newTransform = d3.zoomIdentity
                .translate(currentTranslateX, height / 2)
                .scale(currentScale);
            let new_x = newTransform.rescaleX(x);
            gX.call(xAxis.scale(new_x));
            objects
                .data(dataContainer)
                .attr("transform", (d: { speed: number }) => {
                    return (
                        "translate(" + new_x(d.speed) + "," + height / 2 + ")"
                    );
                });
        }

        function motion(event: WheelEvent) {
            let dx = event.deltaX;
            let dy = event.deltaY;
            let amount: number;
            if (Math.abs(dx) > Math.abs(dy)) {
                amount = -dx;
            } else {
                amount = -dy;
            }
            currentTranslateX += amount;
            currentTranslateX = Math.max(
                -490 * currentScale,
                currentTranslateX
            );
            currentTranslateX = Math.min(40, currentTranslateX);
            event.preventDefault();
            event.stopPropagation();
            updateGraph();
        }

        function drawImages() {
            objects
                .append("rect")
                .attr("height", hsize)
                .attr("width", function (d: { name: string }) {
                    return imageRatios[d.name] * hsize;
                })
                .attr("stroke", "white")
                .style("stroke-width", 2)
                .attr("y", function (d, i) {
                    return (
                        -hsize / 2 +
                        scaleFactor * i -
                        (scaleFactor * objectNumber) / 2
                    );
                });

            objects
                .append("image")
                .attr("height", hsize)
                .attr("width", function (d: { name: string }) {
                    return imageRatios[d.name] * hsize;
                })
                .attr("y", function (d, i) {
                    return (
                        -hsize / 2 +
                        scaleFactor * i -
                        (scaleFactor * objectNumber) / 2
                    );
                })
                .attr("href", (d: { image: string }) => {
                    return `/light-speed/${d.image}`;
                });
        }

        d3.json<SpeedRecord[]>("/light-speed/FastThings.json")
            .then(async (data) => {
                if (!data || disposed) return;
                dataContainer = data.map((d) => ({
                    ...d,
                    speed: Math.round(d.speed * mpsToMph * 100) / 100,
                }));
                await Promise.all(
                    dataContainer.map(async (d) => {
                        const img = new Image();
                        img.src = `/light-speed/${d.image}`;
                        await img.decode();
                        imageRatios[d.name] = img.width / img.height;
                    })
                );
                if (disposed) return;

                objects = canvas
                    .selectAll(".objects")
                    .data(dataContainer)
                    .enter()
                    .append("g")
                    .attr("class", "objects")
                    .attr("transform", (d: { speed: number }) => {
                        return (
                            "translate(" + x(d.speed) + "," + height / 2 + ")"
                        );
                    })
                    .on(
                        "mouseover",
                        function (
                            evt: MouseEvent,
                            d: {
                                name: string;
                                speed: number;
                                description: string;
                            }
                        ) {
                            let tooltipText =
                                '<span style="font-weight: bold; font-size: 12px">' +
                                d.name +
                                "</span><br/>" +
                                '<span style="font-style: italic">' +
                                d.speed +
                                "</span>" +
                                " mph" +
                                "</br>" +
                                "</br>" +
                                d.description;
                            tooltip
                                .transition()
                                .duration(200)
                                .style("opacity", 0.9);
                            tooltip
                                .html(tooltipText)
                                .style("left", evt.offsetX + "px")
                                .style("top", evt.offsetY - 28 + "px");
                        }
                    )
                    .on("mouseout", function () {
                        tooltip.transition().duration(500).style("opacity", 0);
                    });

                objectNumber = data.length;
                drawImages();

                gX = canvas
                    .append("g")
                    .attr("class", "axis axis-x")
                    .attr("transform", "translate(" + 0 + "," + height + ")")
                    .call(xAxis);
                updateGraph();
                svg.on("wheel.zoom", motion, { passive: false });
            })
            .catch(() => {
                if (!disposed) wrapper.text("Visualization data unavailable.");
            });
        return () => {
            disposed = true;
            svg.on(".zoom", null).remove();
            tooltip.remove();
        };
    }, []);

    return <div className={styles.wrapper} />;
}
