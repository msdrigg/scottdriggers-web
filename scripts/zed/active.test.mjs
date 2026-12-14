import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { follow, syncPreview } from "./active.mjs";

test("follow posts and return to browsing without interrupting navigation", () => {
    const root = process.cwd();
    let file;
    const routes = [];
    const tick = follow(
        root,
        () => file,
        (path) => routes.push(path),
    );
    for (const path of [
        "README.md",
        "src/app/page.tsx",
        "blog/2024-03-31-building-roam/index.md",
        "blog/2024-03-28-roam-roku-remote/index.mdx",
        "README.md",
        "../blog/2024-03-31-building-roam/index.md",
    ]) {
        file = join(root, path);
        tick();
        tick();
    }
    assert.deepEqual(routes, [
        "/",
        "/blog/how-i-built-roam/",
        "/blog/roam-roku-remote/",
        "/",
    ]);
});

test("follow an undated draft with and without an explicit slug", async (t) => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } =
        await import("node:fs");
    const { tmpdir } = await import("node:os");
    const root = mkdtempSync(join(tmpdir(), "zed-post-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const dir = join(root, "blog", "draft-test-post");
    mkdirSync(dir, { recursive: true });
    let file = join(dir, "index.md");
    const routes = [];
    const tick = follow(
        root,
        () => file,
        (route) => routes.push(route),
    );
    writeFileSync(file, "---\ntitle: Example\n---\n");
    tick();
    file = join(dir, "index.mdx");
    writeFileSync(file, "---\ntitle: Example\nslug: custom\n---\n");
    tick();
    assert.deepEqual(routes, ["/blog/test-post/", "/blog/custom/"]);
});

test("preview navigation opens post sources without reloading the preview", () => {
    const root = process.cwd();
    const shown = [],
        opened = [];
    const preview = syncPreview(
        root,
        (route) => shown.push(route),
        (file) => opened.push(file),
    );
    const tick = follow(root, () => opened.at(-1), preview.editor);
    tick();
    preview.browser("/");
    preview.browser("/blog/how-i-built-roam");
    tick();
    preview.browser("/blog/how-i-built-roam/");
    preview.browser("/blog/roam-roku-remote/");
    tick();
    preview.browser("/blog/roam-in-app-tips/");
    tick();
    assert.deepEqual(opened, [
        join(root, "blog/2024-03-31-building-roam/index.md"),
        join(root, "blog/2024-03-28-roam-roku-remote/index.mdx"),
        join(root, "blog/draft-roam-in-app-tips/index.md"),
    ]);
    assert.deepEqual(shown, ["/"]);
    assert.equal(preview.route, "/blog/roam-in-app-tips/");
});

test("editor-driven loads and non-post pages do not open editors", () => {
    const opened = [];
    const preview = syncPreview(
        process.cwd(),
        () => {},
        (file) => opened.push(file),
    );
    preview.editor("/blog/how-i-built-roam/");
    preview.browser("/blog/how-i-built-roam/");
    for (const path of [
        "/blog/",
        "/blog/tags/foo/",
        "/blog/archive/",
        "/blog/unknown-post/",
        "/blog/../README.md",
        "/",
    ]) {
        preview.browser(path);
    }
    assert.deepEqual(opened, []);
    preview.browser("/blog/how-i-built-roam/");
    assert.equal(opened.length, 1);
});

test("a delayed tab selection preserves back navigation", () => {
    const shown = [];
    const preview = syncPreview(
        process.cwd(),
        (path) => shown.push(path),
        () => {},
    );
    preview.editor("/");
    preview.browser("/blog/how-i-built-roam/");
    preview.browser("/");
    preview.editor("/blog/how-i-built-roam/");
    assert.equal(preview.route, "/");
    assert.deepEqual(shown, ["/"]);
    preview.editor("/");
    preview.editor("/blog/how-i-built-roam/");
    assert.deepEqual(shown, ["/", "/blog/how-i-built-roam/"]);
});
