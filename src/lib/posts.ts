import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { coverPath } from "./covers";
import { visit, EXIT } from "unist-util-visit";
import { postFolder } from "./post-folder.cjs";
import { parsePost } from "./parse-post";
import matter from "gray-matter";

export const site = "https://scottdriggers.com";
export const blogDir = join(process.cwd(), "blog");

export type Post = {
    title: string;
    slug: string;
    shortUrl?: string;
    date: string | null;
    draft: boolean;
    tags: string[];
    description: string;
    minutes: number;
    folder: string;
    filename: string;
    image?: string;
    cover?: string;
    coverCredit?: { label: string; url: string };
    thumbnail?: string;
    sourceFiles: string[];
};

// Preserve the original /blog/tags/d-3/ permalink.
export function tagSlug(tag: string) {
    return tag
        .toLowerCase()
        .replace(/([a-z])(\d)/g, "$1-$2")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function excerpt(content: string) {
    const intro = content
        .split(/<!--\s*truncate\s*-->|\{\/\*\s*truncate\s*\*\/\}/)[0]
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/^(?:import |export |#|:::|<).*$/gm, "")
        .replace(/!\[.*?\]\(.*?\)/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[`*]/g, "")
        .trim()
        .split(/\r?\n\s*\r?\n/)[0]
        .replace(/\s+/g, " ");
    return intro.length <= 180
        ? intro
        : intro.slice(0, 180).replace(/\s+\S*$/, "") + "…";
}

function firstInlineImage(content: string, filename: string, dir: string) {
    if (!content.includes("![")) return;
    let image: string | undefined;
    visit(parsePost(content, filename), "image", (node) => {
        if (/^(\/|[a-z]+:)/i.test(node.url)) return;
        const path = resolve(dir, decodeURIComponent(node.url.split("#")[0]));
        if (
            path.startsWith(dir + sep) &&
            /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(path) &&
            existsSync(path)
        ) {
            image = relative(dir, path);
            return EXIT;
        }
    });
    return image;
}

export function readPosts(): Post[] {
    const result: Post[] = [];
    const slugs = new Set(["archive", "tags", "authors", "page"]);
    for (const folder of readdirSync(blogDir)) {
        const dir = join(blogDir, folder);
        const filename = ["index.md", "index.mdx"].find((name) =>
            existsSync(join(dir, name)),
        );
        if (!filename) continue;

        const file = join(dir, filename);
        const { data, content } = matter(readFileSync(file, "utf8"));
        const { date, slug, draft } = postFolder(folder, data);
        const { title, shortUrl, tags = [], sourceFiles = [], image } = data;
        if (typeof title !== "string" || !title.trim())
            throw new Error(`${file} needs a title`);
        // Reserve both paths even for drafts so publishing cannot shadow a link.
        for (const [field, value] of Object.entries({ slug, shortUrl })) {
            if (field === "shortUrl" && value === undefined) continue;
            if (
                typeof value !== "string" ||
                !/^[a-z0-9][a-z0-9-]*$/.test(value) ||
                slugs.has(value)
            ) {
                throw new Error(
                    `Invalid or duplicate ${field} "${value}" in ${file}`,
                );
            }
            slugs.add(value);
        }
        if (draft && process.env.NODE_ENV !== "development") continue;
        if (
            !Array.isArray(tags) ||
            tags.some((t) => typeof t !== "string" || !tagSlug(t))
        ) {
            throw new Error(`Expected a list of tags in ${file}`);
        }
        if (
            !Array.isArray(sourceFiles) ||
            sourceFiles.some(
                (name) =>
                    typeof name !== "string" ||
                    !/^[\w-]+(?:\.module)?\.(tsx?|jsx?|css)$/.test(name) ||
                    !existsSync(join(dir, name)),
            )
        )
            throw new Error(`Invalid sourceFiles in ${file}`);
        const dedicatedCover = [
            "cover.svg",
            "cover.png",
            "cover.jpg",
            "cover.webp",
        ].find((name) => existsSync(join(dir, name)));
        const inline =
            !dedicatedCover ||
            data.thumbnail === "inline" ||
            data.cover === "inline"
                ? firstInlineImage(content, filename, dir)
                : undefined;
        const coverSource = data.cover === "inline" ? inline : dedicatedCover;
        const cover = data.cover === false ? undefined : coverSource;
        if (data.cover === "inline" && !cover)
            throw new Error(
                `Expected a local image for cover: inline in ${file}`,
            );
        const thumbnail =
            data.thumbnail === "inline"
                ? (inline ?? coverSource)
                : (coverSource ?? inline);
        const { coverCredit } = data;
        if (
            coverCredit !== undefined &&
            (!cover ||
                typeof coverCredit?.label !== "string" ||
                !coverCredit.label.trim() ||
                typeof coverCredit.url !== "string" ||
                !URL.canParse(coverCredit.url) ||
                new URL(coverCredit.url).protocol !== "https:")
        )
            throw new Error(`Invalid coverCredit in ${file}`);
        result.push({
            cover,
            coverCredit,
            thumbnail,
            sourceFiles,
            folder,
            filename,
            date,
            title,
            slug,
            shortUrl,
            tags,
            draft,
            description: data.description || excerpt(content) || title,
            minutes: Math.max(
                1,
                Math.ceil(content.trim().split(/\s+/).length / 220),
            ),
            image: image
                ? new URL(image, `${site}/media/${folder}/`).href.replace(
                      site,
                      "",
                  )
                : thumbnail
                  ? coverPath(folder, 1200, "jpg")
                  : undefined,
        });
    }
    return result.sort((a, b) => {
        if (a.draft !== b.draft) return a.draft ? -1 : 1;
        if (a.date === null || b.date === null) {
            if (a.date === b.date) return a.title.localeCompare(b.title);
            return a.date === null ? -1 : 1;
        }
        return b.date.localeCompare(a.date);
    });
}

export const posts = readPosts();
