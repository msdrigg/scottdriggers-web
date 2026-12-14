import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { renderImage } from "../src/lib/image-cache.ts";

test("image cache reuses identical inputs and invalidates changed inputs", async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "site-media-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const source = join(dir, "photo.png");
    const cache = join(dir, "cache");
    const writeSource = (background) =>
        sharp({ create: { width: 32, height: 32, channels: 3, background } })
            .png()
            .toFile(source);
    const transform = { resize: { width: 16 }, format: "webp" };
    const render = (changes = {}) =>
        renderImage(source, { ...transform, ...changes }, cache);

    await writeSource("red");
    const first = await render();
    const [file] = await readdir(cache);
    const path = join(cache, file);
    await utimes(path, 1, 1);
    assert.deepEqual(await render(), first);
    assert.equal((await stat(path)).mtimeMs, 1000);

    const smaller = await render({ resize: { width: 8 } });
    assert.equal((await sharp(smaller).metadata()).width, 8);
    await render({ options: { quality: 60 } });
    await render({ format: "jpeg" });
    await writeSource("blue");
    const [a, b] = await Promise.all([render(), render()]);
    assert.notDeepEqual(a, first);
    assert.deepEqual(a, b);
    assert.equal((await readdir(cache)).length, 5);
});
