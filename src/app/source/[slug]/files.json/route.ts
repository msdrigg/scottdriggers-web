import { readFileSync } from "node:fs";
import { join, extname } from "node:path";
import { codeToHtml } from "shiki";
import { blogDir, posts } from "@/lib/posts";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
    return posts
        .filter((post) => post.sourceFiles.length)
        .map(({ slug }) => ({ slug }));
}

// Only files explicitly selected in the post's frontmatter are exported.
export async function GET(
    _: Request,
    context: { params: Promise<{ slug: string }> },
) {
    const { slug } = await context.params;
    const post = posts.find((p) => p.slug === slug);
    if (!post?.sourceFiles.length) return new Response(null, { status: 404 });
    const files = await Promise.all(
        post.sourceFiles.map(async (name) => {
            const source = readFileSync(
                join(blogDir, post.folder, name),
                "utf8",
            );
            const html = await codeToHtml(source, {
                lang: extname(name).slice(1),
                theme: "github-dark",
            });
            return { name, html };
        }),
    );
    return Response.json(files);
}
