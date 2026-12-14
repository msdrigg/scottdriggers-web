import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { postFolder } from "../src/lib/post-folder.cjs";
import markdown from "./markdown.cjs";

test("renaming an undated draft preserves its default slug", () => {
    assert.deepEqual(postFolder("draft-my-post", {}), {
        slug: "my-post",
        draft: true,
        date: null,
    });
    assert.deepEqual(postFolder("2028-02-29-my-post", {}), {
        slug: "my-post",
        draft: false,
        date: "2028-02-29",
    });
    assert.equal(
        postFolder("draft-my-post", { slug: "custom" }).slug,
        "custom",
    );
});

test("either draft marker prevents production compilation", async () => {
    for (const [folder, draft] of [
        ["draft-example", false],
        ["draft-example", true],
        ["2025-06-01-example", true],
    ]) {
        assert.equal(postFolder(folder, { draft }).draft, true);
        const output = await markdown.call(
            { resourcePath: `blog/${folder}/index.mdx`, mode: "production" },
            `---\ndraft: ${draft}\n---\nUnpublished text`,
        );
        assert.doesNotMatch(output, /Unpublished text/);
    }
});

test("invalid dates, missing names and non-boolean flags are rejected", () => {
    for (const folder of ["2025-02-29-post", "draft-", "no-prefix"])
        assert.throws(() => postFolder(folder, {}));
    assert.throws(() => postFolder("draft-post", { draft: "false" }));
});

test("standalone Markdown pages need no post prefix", async () => {
    const output = await markdown.call(
        { resourcePath: "src/app/about/content.md", mode: "production" },
        "# About",
    );
    assert.match(output, /About/);
});

test("local MDX imports use responsive images without rewriting links", async () => {
    const folder = "2024-03-28-roam-roku-remote";
    const output = await markdown.call(
        {
            resourcePath: resolve("blog", folder, "index.mdx"),
            mode: "production",
            addDependency() {},
        },
        `import icon from "./assets/app-icon.png"

![Inline](./assets/app-icon.png#square)

<a href={icon.src}><img src={icon.src} sizes="288px" alt="Icon" /></a>

<img src="https://example.org/remote.png" alt="Remote" />`,
    );
    const url = `/media/${folder}/assets/app-icon.png`;
    assert.ok(output.includes(`src: "${url}#square"`));
    assert.ok(output.includes(`src: "${url}"`));
    assert.match(output, /ResponsiveImage/);
    assert.match(output, /sizes: "288px"/);
    assert.match(output, /href: icon\.src/);
    assert.ok(output.includes('src: "https://example.org/remote.png"'));
});
