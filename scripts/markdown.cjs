const path = require("node:path");
const fs = require("node:fs");
const matter = require("gray-matter");
const { postFolder } = require("../src/lib/post-folder.cjs");

const CALLOUT = /^callout:(info|warning|note):/;

// Compile local posts as server components. Only explicitly interactive imports
// cross the client boundary.
module.exports = async function (source) {
    const { content, data } = matter(source);
    const dir = path.dirname(this.resourcePath);
    const draft =
        path.basename(path.dirname(dir)) === "blog"
            ? postFolder(path.basename(dir), data).draft
            : data.draft;
    if (this.mode === "production" && draft)
        return "export default function Draft(){return null}";
    const { compile } = await import("@mdx-js/mdx");
    const { default: gfm } = await import("remark-gfm");
    const { visit } = await import("unist-util-visit");
    const { toString } = await import("mdast-util-to-string");
    const { default: Slugger } = await import("github-slugger");
    const slugger = new Slugger();
    const mediaUrl = (url) => {
        const [pathname] = url.split("#");
        const file = path.resolve(dir, decodeURIComponent(pathname));
        if (!file.startsWith(dir + path.sep) || !fs.existsSync(file))
            throw Error("Invalid post image: " + url);
        this.addDependency(file);
        const relative = path
            .relative(dir, file)
            .split(path.sep)
            .map(encodeURIComponent)
            .join("/");
        return `/media/${path.basename(dir)}/${relative}${url.slice(pathname.length)}`;
    };
    const postMarkup = () => (tree) => {
        visit(tree, "heading", (node) => {
            node.data = { hProperties: { id: slugger.slug(toString(node)) } };
        });
        visit(tree, "image", (node) => {
            if (/^(\/|[a-z]+:)/i.test(node.url)) return;
            node.url = mediaUrl(node.url);
            node.data = { hProperties: { loading: "lazy" } };
        });
        // Explicit JSX bypasses MDX's img mapping. Resolve local default
        // imports here, leaving the original import available for links.
        const imports = new Map();
        visit(tree, "mdxjsEsm", (node) => {
            for (const statement of node.data.estree.body) {
                if (statement.type !== "ImportDeclaration") continue;
                const url = statement.source.value;
                const spec = statement.specifiers.find(
                    (item) => item.type === "ImportDefaultSpecifier",
                );
                if (spec && /^\.\/.*\.(png|jpe?g|webp|avif)$/i.test(url))
                    imports.set(spec.local.name, url);
            }
        });
        visit(tree, ["mdxJsxFlowElement", "mdxJsxTextElement"], (node) => {
            if (
                node.name !== "img" ||
                node.attributes.some((attr) => attr.name === "srcSet")
            )
                return;
            const src = node.attributes.find((attr) => attr.name === "src");
            const expr = src?.value?.data?.estree?.body[0]?.expression;
            let name;
            if (expr?.type === "Identifier") name = expr.name;
            if (
                expr?.type === "MemberExpression" &&
                !expr.computed &&
                expr.property.name === "src"
            )
                name = expr.object.name;
            const url = imports.get(name);
            if (!url) return;
            node.name = "ResponsiveImage";
            src.value = mediaUrl(url);
        });
        // Callouts arrive as blockquotes whose title starts with a marker.
        visit(tree, "blockquote", (node) => {
            const title = node.children[0];
            const strong = title?.children?.[0];
            const first = strong?.type === "strong" && strong.children[0];
            const match = first?.type === "text" && first.value.match(CALLOUT);
            if (!match) return;
            first.value = first.value.slice(match[0].length);
            node.data = {
                hProperties: { className: ["callout", "callout-" + match[1]] },
            };
            title.data = { hProperties: { className: ["callout-title"] } };
        });
        visit(tree, "link", (node) => {
            const match = node.url.match(
                /^\/blog\/([\w-]+)\/index\.mdx?(#.*)?$/,
            );
            if (!match) return;
            const target = path.resolve(node.url.slice(1).split("#")[0]);
            this.addDependency(target);
            node.url =
                "/blog/" +
                postFolder(match[1], matter.read(target).data).slug +
                "/" +
                (match[2] || "");
        });
    };
    // Preserve the existing :::info, :::note and :::warning syntax.
    const body = content.replace(
        /^:::(info|warning|note)[ \t]*(.*)\r?\n([\s\S]*?)^:::[ \t]*$/gm,
        (_, kind, title, text) =>
            "> **" +
            `callout:${kind}:` +
            (title.trim() || kind[0].toUpperCase() + kind.slice(1)) +
            "**\n>\n" +
            text.trim().replace(/^/gm, "> "),
    );
    const result = await compile(
        { value: body, path: this.resourcePath },
        {
            format: this.resourcePath.endsWith(".mdx") ? "mdx" : "md",
            remarkPlugins: [gfm, postMarkup],
        },
    );
    return String(result);
};
