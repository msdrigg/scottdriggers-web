// A projected height field for the homepage, rendered once at build time.
export const dynamic = "force-static";
export function GET() {
    function point(u: number, v: number) {
        const hill = (x: number, y: number, width: number) =>
            Math.exp(-((u - x) ** 2 + (v - y) ** 2) / width);
        const z =
            141 * hill(0.24, -0.24, 0.24) +
            74 * hill(-0.63, 0.16, 0.21) -
            31 * hill(-0.15, 0.38, 0.1) +
            50 * hill(0.64, 0.6, 0.16);
        return [220 + 124 * u + 86 * v, 197 - 45 * u + 64 * v - z]
            .map((x) => x.toFixed(1))
            .join(" ");
    }
    const lines = [];
    for (let i = 0; i <= 40; i++) {
        const v = i / 20 - 1;
        const samples = Array.from({ length: 81 }, (_, j) => j / 40 - 1);
        lines.push(
            "M" + samples.map((u) => point(u, v)).join("L"),
            "M" + samples.map((u) => point(v, u)).join("L"),
        );
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 320">
 <defs><linearGradient id="ink" x2=".2" y2="1"><stop stop-color="#124ade"/><stop offset="1" stop-color="#5f98ed"/></linearGradient></defs>
 <path fill="none" stroke="url(#ink)" stroke-width=".85" d="${lines.join("")}"/></svg>`;
    return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
