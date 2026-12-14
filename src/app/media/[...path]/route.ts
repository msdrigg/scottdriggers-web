import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import {
    coverPath,
    formats,
    headerWidths,
    thumbnailWidths,
} from "@/lib/covers";
import { originals, responsiveImages } from "@/lib/responsive-images";
import { posts } from "@/lib/posts";

export const dynamic = "force-static";
export const dynamicParams = false;
const covers = new Map<
    string,
    { source: string; width: number; format: (typeof formats)[number] }
>();
for (const { folder, cover, thumbnail } of posts) {
    if (!thumbnail) continue;
    const variants = [
        ["thumbnail", thumbnail, thumbnailWidths, formats],
        [
            "cover",
            cover ?? thumbnail,
            cover ? headerWidths : [1200],
            cover ? formats : (["jpg"] as const),
        ],
    ] as const;
    for (const [kind, file, widths, types] of variants) {
        for (const width of widths) {
            for (const format of types) {
                covers.set(coverPath(folder, width, format, kind), {
                    source: join("blog", folder, file),
                    width,
                    format,
                });
            }
        }
    }
}
export async function generateStaticParams() {
    const { variants } = await responsiveImages();
    return [...originals.keys(), ...covers.keys(), ...variants.keys()].map(
        (url) => ({
            path: url.slice("/media/".length).split("/"),
        }),
    );
}
export async function GET(
    _: Request,
    context: { params: Promise<{ path: string[] }> },
) {
    const file = (await context.params).path.join("/");
    const url = "/media/" + file;
    const { variants } = await responsiveImages();
    const variant = variants.get(url);
    if (variant) {
        const image = sharp(variant.source)
            .autoOrient()
            .resize({ width: variant.width, withoutEnlargement: true });
        const bytes =
            variant.format === "avif"
                ? await image.avif({ quality: 60, effort: 4 }).toBuffer()
                : await image.webp({ quality: 85 }).toBuffer();
        return new Response(new Uint8Array(bytes), {
            headers: { "Content-Type": "image/" + variant.format },
        });
    }
    const cover = covers.get(url);
    const original = originals.get(url);
    if (!cover && !original) return new Response(null, { status: 404 });
    const ext = file.split(".").pop();
    const type = ext === "svg" ? "svg+xml" : ext === "jpg" ? "jpeg" : ext;
    const bytes = cover
        ? await sharp(cover.source)
              .autoOrient()
              .resize(cover.width, cover.width / 2)
              .flatten({ background: "#11171f" })
              .toFormat(cover.format === "jpg" ? "jpeg" : cover.format)
              .toBuffer()
        : readFileSync(original!);
    return new Response(new Uint8Array(bytes), {
        headers: { "Content-Type": "image/" + type },
    });
}
