import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp, {
    type ResizeOptions,
    type FlattenOptions,
    type AvifOptions,
    type WebpOptions,
} from "sharp";

type Transform = {
    resize: ResizeOptions;
    flatten?: FlattenOptions;
    format: "avif" | "webp" | "jpeg";
    options?: AvifOptions | WebpOptions;
};

// Pages restores .next/cache between builds. Only requested files reach out/.
export async function renderImage(
    source: string,
    transform: Transform,
    directory = ".next/cache/site-media",
) {
    const input = await readFile(source);
    const key = createHash("sha256")
        .update(JSON.stringify(["autoOrient-v1", sharp.versions, transform]))
        .update(input)
        .digest("hex");
    const path = join(directory, key);
    try {
        return await readFile(path);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }

    const image = sharp(input).autoOrient().resize(transform.resize);
    if (transform.flatten) image.flatten(transform.flatten);
    const bytes = await image
        .toFormat(transform.format, transform.options)
        .toBuffer();

    // Parallel static workers must never read a partially written image.
    await mkdir(directory, { recursive: true });
    const temporary = path + "." + randomUUID();
    await writeFile(temporary, bytes);
    await rename(temporary, path);
    return bytes;
}
