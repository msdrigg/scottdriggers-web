import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parsePost } from "./parse-post";
import { Feed } from "feed";
import matter from "gray-matter";
import { toHtml } from "hast-util-to-html";
import { toHast } from "mdast-util-to-hast";
import { visit } from "unist-util-visit";
import { blogDir, posts, site, type Post } from "./posts";

// Feed readers need absolute URLs and HTML without the React demos.
function renderContent(post: Post, link: string) {
    const { content } = matter(
        readFileSync(join(blogDir, post.folder, post.filename), "utf8"),
    );
    const tree = parsePost(content, post.filename);
    visit(tree, "image", (node) => {
        node.url = new URL(node.url, `${site}/media/${post.folder}/`).href;
    });
    visit(tree, "link", (node) => {
        const target = posts.find(
            (item) => node.url === `/blog/${item.folder}/${item.filename}`,
        );
        node.url = target
            ? `${site}/blog/${target.slug}/`
            : new URL(node.url, link + "/").href;
    });
    const html = toHast(tree, {
        unknownHandler(state, node) {
            // Keep the text in JSX wrappers, skipping expressions and imports.
            return "children" in node ? state.all(node) : [];
        },
    });
    return (
        toHtml(html) + `<p><a href="${link}">Read on scottdriggers.com</a></p>`
    );
}

export function createFeed() {
    const blog = `${site}/blog`;
    const author = { name: "Scott Driggers", link: site };
    const published = posts.filter(
        (post): post is Post & { date: string } =>
            !post.draft && post.date !== null,
    );
    const feed = new Feed({
        title: "Scott's Blog",
        description:
            "Sporadic writings mostly about software development by Scott Driggers.",
        id: blog,
        link: blog,
        language: "en",
        updated: published.length ? new Date(published[0].date) : undefined,
        copyright: `© ${new Date().getFullYear()} Scott Driggers`,
        author,
        favicon: `${site}/img/scott-avatar.png`,
        feedLinks: { rss: `${blog}/rss.xml`, atom: `${blog}/atom.xml` },
    });
    for (const post of published) {
        // Keep pre-migration item IDs so existing subscribers don't see duplicates.
        const link = `${blog}/${post.slug}`;
        feed.addItem({
            id: link,
            link,
            title: post.title,
            author: [author],
            date: new Date(post.date),
            description: post.description,
            content: renderContent(post, link),
            category: post.tags.map((tag) => ({ name: tag, term: tag })),
        });
    }
    return feed;
}
