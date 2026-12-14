import type { MetadataRoute } from "next";
import { posts, site, tagSlug } from "@/lib/posts";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
    const published = posts.filter((post) => !post.draft);
    const tags = new Set(published.flatMap((post) => post.tags.map(tagSlug)));
    return [
        "/",
        "/projects/",
        "/about/",
        "/affinity-for-scotland/",
        "/blog/",
        "/blog/archive/",
        "/blog/authors/",
        "/blog/tags/",
        ...Array.from(tags, (tag) => `/blog/tags/${tag}/`),
        ...published.map((post) => `/blog/${post.slug}/`),
        ...Array.from(
            { length: Math.ceil(published.length / 10) - 1 },
            (_, i) => `/blog/page/${i + 2}/`,
        ),
    ].map((path) => ({ url: site + path }));
}
