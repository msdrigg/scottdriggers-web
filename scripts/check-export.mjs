import { strict as assert } from "node:assert";
import { globSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";
import sharp from "sharp";
import { postFolder } from "../src/lib/post-folder.cjs";
const read = (file) => readFileSync(file, "utf8");
const pages = globSync("out/**/*.html");
assert.ok(pages.includes("out/index.html"));
const feeds = ["rss", "atom"].map((type) => read("out/blog/" + type + ".xml"));
const sitemap = read("out/sitemap.xml");
const locations = Array.from(
    sitemap.matchAll(/<loc>([^<]+)<\/loc>/g),
    (match) => match[1],
);
assert.ok(locations.length > 0, "Empty sitemap");
for (const url of locations) {
    const file = join("out", new URL(url).pathname, "index.html");
    const head = read(file).split("</head>", 1)[0];
    const links = head.match(/<link\b[^>]*\brel="canonical"[^>]*>/g) ?? [];
    assert.equal(links.length, 1, `Expected one canonical link in ${file}`);
    assert.equal(links[0].match(/\bhref="([^"]+)"/)?.[1], url, file);
}
const projects = read("out/projects/index.html");
assert.ok(sitemap.includes("/projects/</loc>"));
for (const [, id] of read("out/index.html").matchAll(
    /href="\/projects\/#([^"]+)"/g,
)) {
    assert.ok(projects.includes(`id="${id}"`), "Missing project: " + id);
}
for (const [, id] of projects.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(
        projects.includes(`id="${id}"`),
        "Missing project section: " + id,
    );
}
const redirects = new Set(read("out/_redirects").split("\n"));
for (const source of globSync("blog/*/index.{md,mdx}")) {
    const { data, content } = matter(read(source));
    const folder = source.split("/")[1];
    const { slug, draft } = postFolder(folder, data);
    const path = "/blog/" + slug;
    const published = !draft;
    assert.equal(existsSync("out" + path + "/index.html"), published, slug);
    assert.equal(sitemap.includes(path + "/</loc>"), published, slug);
    for (const feed of feeds)
        assert.equal(feed.includes(path + "<"), published, slug);
    if (data.shortUrl) {
        const alias = "/blog/" + data.shortUrl;
        for (const from of [alias, alias + "/"])
            assert.equal(
                redirects.has(`${from} ${path}/ 301`),
                published,
                from,
            );
        assert.ok(!sitemap.includes(alias + "/</loc>"), alias);
    }
    if (!published) {
        assert.ok(!existsSync("out/media/" + folder));
        assert.ok(!existsSync("out/media/responsive/media/" + folder));
    } else {
        const hasCover =
            data.cover === "inline" ||
            globSync("blog/" + folder + "/cover.{svg,png,jpg,webp}").length > 0;
        const hasHeader = hasCover && data.cover !== false;
        const html = read("out" + path + "/index.html");
        if (data.coverCredit)
            assert.ok(
                html.includes(
                    `href="${data.coverCredit.url.replaceAll("&", "&amp;")}"`,
                ),
                slug,
            );
        const hasThumbnail =
            hasCover ||
            (content.includes("![") &&
                html.includes('src="/media/' + folder + "/"));
        const prefix = "/media/" + folder + "/cover-";
        assert.equal(html.includes(prefix + "768.jpg"), hasHeader, slug);
        assert.equal(
            read("out/blog/index.html").includes(
                "/media/" + folder + "/thumbnail-256.jpg",
            ),
            hasThumbnail,
            slug,
        );
        assert.equal(
            globSync("out/media/" + folder + "/cover.*").length,
            0,
            slug,
        );
    }
}
const checked = new Map();
async function checkVariant(path, descriptor) {
    if (checked.has(path))
        return assert.equal(descriptor, checked.get(path), path);
    const original = path.slice(
        "/media/responsive".length,
        path.lastIndexOf("/"),
    );
    const { autoOrient } = await sharp(join("out", original)).metadata();
    const { width, height } = await sharp(join("out", path)).metadata();
    assert.equal(descriptor, width + "w", path);
    assert.ok(width <= autoOrient.width, path);
    const scaled = (width * autoOrient.height) / autoOrient.width;
    assert.ok(Math.abs(height - scaled) <= 1, path);
    checked.set(path, descriptor);
}

for (const file of pages) {
    const html = read(file);
    assert.doesNotMatch(
        html,
        /\[object Object\]|<p[^>]*>\s*<p[ >]|Only visible in development/,
        file,
    );
    for (const [picture] of html.matchAll(
        /<picture class="responsive">.*?<\/picture>/gs,
    )) {
        for (const format of ["avif", "webp"]) {
            const source = picture.match(
                new RegExp(`<source [^>]*type="image/${format}"[^>]*>`),
            )?.[0];
            assert.ok(
                source &&
                    source.includes('sizes="') &&
                    /srcset="/i.test(source),
                file,
            );
        }
        assert.match(picture, /<img [^>]*width="\d+"[^>]*height="\d+"/, file);
    }
    for (const [, candidates] of html.matchAll(/\ssrcset="([^"]+)"/gi)) {
        for (const candidate of candidates.split(",")) {
            const [url, descriptor] = candidate.trim().split(/\s+/);
            if (!url.startsWith("/media/")) continue;
            const path = decodeURIComponent(url);
            assert.ok(existsSync(join("out", path)), file + " → " + url);
            if (path.startsWith("/media/responsive/"))
                await checkVariant(path, descriptor);
        }
    }
    for (const [, url] of html.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) {
        if (url.startsWith("//")) continue;
        const path = decodeURIComponent(url.split(/[?#]/)[0]);
        assert.ok(existsSync(join("out", path)), file + " → " + url);
    }
}
console.log(
    "Checked",
    checked.size,
    "responsive variants, links, post visibility, RSS, Atom, sitemap and canonical URLs across",
    pages.length,
    "pages",
);
