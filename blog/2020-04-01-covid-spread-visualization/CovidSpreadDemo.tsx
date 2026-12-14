import { readFileSync } from "node:fs";
import { join } from "node:path";
import { csvParse, geoAlbers, geoPath } from "d3";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import CountyMap from "./CountyMap";

type MapData = Topology<{ places: GeometryCollection<{ NAME: string }> }>;
type Point = [number, number];

const projection = geoAlbers()
    .parallels([32.5, 34 + 50 / 60])
    .rotate([81, 0])
    .scale(6000)
    .translate([155, -340]);

// Simplify shared arcs once, before joining them into county polygons. Both
// sides of each border keep the same vertices, within 0.15 SVG pixels.
function simplify(points: Point[]) {
    const result = [points[0]];
    function segment(first: number, last: number) {
        const [x, y] = points[first];
        const dx = points[last][0] - x,
            dy = points[last][1] - y;
        const lengthSquared = dx * dx + dy * dy;
        let farthest = 0.15,
            split = -1;
        for (let i = first + 1; i < last; i++) {
            const u = points[i][0] - x,
                v = points[i][1] - y;
            const t = lengthSquared
                ? Math.max(0, Math.min(1, (u * dx + v * dy) / lengthSquared))
                : 0;
            const distance = Math.hypot(u - t * dx, v - t * dy);
            if (distance > farthest) {
                farthest = distance;
                split = i;
            }
        }
        if (split === -1) result.push(points[last]);
        else {
            segment(first, split);
            segment(split, last);
        }
    }
    segment(0, points.length - 1);
    return result;
}

function read(name: string) {
    return readFileSync(
        join(process.cwd(), "public/covid-spread-sc", name),
        "utf8",
    );
}

// All geography and CSV work runs during static generation.
export default function CovidSpreadDemo() {
    const topology: MapData = JSON.parse(read("counties.json"));
    const cases = csvParse(read("SC_VIRUS_TOTAL_CUMULATIVE.csv"));
    const deaths = csvParse(read("SC_VIRUS_DEATH_CUMULATIVE.csv"));
    const shapes = feature(topology, topology.objects.places).features;
    const original = geoPath(projection);
    const projected = {
        ...topology,
        arcs: topology.arcs.map((arc) =>
            simplify(arc.map(([lon, lat]) => projection([lon, lat])!)),
        ),
    };
    const path = geoPath().digits(1);
    const counties = feature(projected, projected.objects.places)
        .features.map((shape, index) => {
            const name = shape.properties.NAME;
            const [cx, cy] = original.centroid(shapes[index]);
            // Place Charleston's marker on land, as in the original map.
            const x = cx - (name === "Charleston" ? 15 : 0);
            const y = cy + (name === "Charleston" ? 12 : 0);
            const counts = cases.map((row, day): [number, number] => {
                const pair: [number, number] = [
                    Number(row[name]),
                    Number(deaths[day]?.[name]),
                ];
                if (!pair.every(Number.isFinite))
                    throw new Error(`Missing counts for ${name} on day ${day}`);
                return pair;
            });
            return {
                name,
                x: +x.toFixed(2),
                y: +y.toFixed(2),
                outline: path(shape)!,
                counts,
            };
        })
        .sort((a, b) => a.name.localeCompare(b.name, "en"));
    const maxCases = Math.max(
        ...counties.flatMap((c) => c.counts.map(([count]) => count)),
    );
    const dates = cases.map((_, i) =>
        new Date(2020, 2, 6 + i).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
        }),
    );
    return <CountyMap counties={counties} maxCases={maxCases} dates={dates} />;
}
