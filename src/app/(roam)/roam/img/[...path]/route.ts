import { globSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { imageDir } from "@/lib/roam/pages";

export const dynamic = "force-static";
export const dynamicParams = false;

const files = globSync("**/*.{png,webp,avif,jpg,svg,ico}", {
    cwd: imageDir,
}).map((file) => file.split(sep));

const types: Record<string, string> = {
    svg: "svg+xml",
    ico: "x-icon",
    jpg: "jpeg",
};

export function generateStaticParams() {
    return files.map((path) => ({ path }));
}

export async function GET(
    _: Request,
    context: { params: Promise<{ path: string[] }> },
) {
    const { path } = await context.params;
    if (!files.some((file) => file.join("/") === path.join("/")))
        return new Response(null, { status: 404 });
    const type = path.at(-1)!.split(".").pop()!;
    return new Response(new Uint8Array(readFileSync(join(imageDir, ...path))), {
        headers: { "Content-Type": "image/" + (types[type] ?? type) },
    });
}
