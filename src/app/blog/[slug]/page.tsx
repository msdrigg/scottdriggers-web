import { AuthorLinks } from "@/components/AuthorLinks";
import Link from "next/link";
import SourcePanel from "@/components/SourcePanel";
import Subscribe from "@/components/Subscribe";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { posts, site } from "@/lib/posts";
import { Tags, DateLabel, Cover } from "@/components/Posts";
import { components } from "@/components/Markdown";

export const dynamicParams = false;
export function generateStaticParams() {
    return posts.map(({ slug }) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
async function findPost({ params }: Props) {
    const { slug } = await params;
    return posts.find((p) => p.slug === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
    const { title, description, slug, image, draft } = await findPost(props);
    const url = site + "/blog/" + slug + "/";
    return {
        title,
        description,
        alternates: { canonical: url },
        openGraph: {
            type: "article",
            title,
            description,
            url,
            images: image ? [image] : [],
        },
        robots: draft ? { index: false } : undefined,
    };
}
export default async function Article(props: Props) {
    const post = await findPost(props);
    const { default: Content } = await import(
        /* webpackInclude: /\/index\.mdx?$/ */ `../../../../blog/${post.folder}/${post.filename}`
    );
    const index = posts.indexOf(post);
    const older = posts[index + 1],
        newer = posts[index - 1];
    return (
        <article>
            <header className="intro">
                {post.draft && (
                    <div className="banner">
                        Draft · Only visible in development
                    </div>
                )}
                <div className="meta">
                    <Link href="/blog/">Blog</Link> /{" "}
                    {post.date && (
                        <>
                            <DateLabel post={post} /> ·{" "}
                        </>
                    )}
                    {post.minutes} min read
                    <AuthorLinks folder={post.folder} />
                </div>
                <h1>{post.title}</h1>
                <Tags items={post.tags} />
                {process.env.NODE_ENV === "development" && (
                    <details className="frontmatter">
                        <summary>Frontmatter</summary>
                        <pre>
                            {readFileSync(
                                join("blog", post.folder, post.filename),
                                "utf8",
                            )
                                .split(/^---\s*$/m)[1]
                                ?.trim()}
                        </pre>
                    </details>
                )}
                {post.cover && (
                    <figure>
                        <Cover post={post} />
                        {post.coverCredit && (
                            <figcaption>
                                <a href={post.coverCredit.url}>
                                    {post.coverCredit.label} ↗
                                </a>
                            </figcaption>
                        )}
                    </figure>
                )}
            </header>
            <div className="prose">
                <Content components={components} />
            </div>
            {post.sourceFiles.length > 0 && <SourcePanel slug={post.slug} />}
            <Subscribe />
            <nav className="adjacent">
                {older && <Link href={`/blog/${older.slug}/`}>← {older.title}</Link>}
                {newer && <Link href={`/blog/${newer.slug}/`}>{newer.title} →</Link>}
            </nav>
        </article>
    );
}
