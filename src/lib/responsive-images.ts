import { globSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { posts } from "./posts";
import { imageDir as roamImages } from "./roam/pages";

export const originals = new Map<string, string>();
for (const { folder } of posts) {
    const cwd = join("blog", folder);
    const files = globSync("**/*.{jpg,jpeg,png,gif,webp,avif,svg}", { cwd });
    for (const file of files) {
        if (/^cover\.(svg|png|jpg|webp)$/.test(file)) continue;
        originals.set(`/media/${folder}/${file}`, join(cwd, file));
    }
}

const articleWidths = [256, 384, 576, 768, 1024, 1200, 1600];
const photos = new Map<string, readonly number[]>([
    ["/img/scott.webp", [576, 768, 960, 1200, 1600, 2048]],
    ["/img/scott-hiking.webp", articleWidths],
    ["/img/scott-avatar.png", [38, 76, 115, 152, 230, 320]],
    ["/roam/img/roam-icon.png", [32, 64, 96]],
    ["/roam/img/screenshots.png", [384, 640, 960, 1280, 1740]],
    ...["add", "settings", "touchpad", "widget"].map(
        (name) =>
            [`/roam/img/guides/${name}.webp`, [384, 576, 768, 1024]] as const,
    ),
]);

export const imageFormats = ["avif", "webp"] as const;
type Variant = {
    source: string;
    width: number;
    format: (typeof imageFormats)[number];
    url: string;
};

type ImageInfo = { width: number; height: number; variants: Variant[] };

// The page and the static route share one list of candidates per source.
async function catalog() {
    const images = new Map<string, ImageInfo>();
    const variants = new Map<string, Variant>();
    const sources = new Map(originals);
    for (const src of photos.keys())
        sources.set(
            src,
            src.startsWith("/roam/img/")
                ? join(roamImages, src.slice("/roam/img/".length))
                : join("public", src),
        );

    for (const [src, source] of sources) {
        if (/\.(gif|svg)$/i.test(src)) continue;
        const metadata = await sharp(source).metadata();
        if ((metadata.pages ?? 1) > 1) continue;
        const { width, height } = metadata.autoOrient;
        const widths = photos.get(src) ?? articleWidths;
        const limit = Math.min(width, widths[widths.length - 1]);
        const candidates = [...widths.filter((w) => w < limit), limit];
        const info: ImageInfo = { width, height, variants: [] };
        for (const format of imageFormats) {
            for (const w of candidates) {
                const url = `/media/responsive${src}/${w}.${format}`;
                const variant = {
                    source,
                    width: w,
                    format,
                    url: url.split("/").map(encodeURIComponent).join("/"),
                };
                info.variants.push(variant);
                variants.set(url, variant);
            }
        }
        images.set(src, info);
    }
    return { images, variants };
}

let pending: ReturnType<typeof catalog> | undefined;
export function responsiveImages() {
    return (pending ??= catalog());
}
