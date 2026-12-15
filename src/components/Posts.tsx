import Link from "next/link";
import { AuthorLinks } from "@/components/AuthorLinks";
import {
    coverPath,
    formats,
    headerWidths,
    thumbnailWidths,
} from "@/lib/covers";
import { posts, tagSlug, type Post } from "@/lib/posts";

export function Cover({
    post,
    thumbnail = false,
    thumbnailSizes = "(max-width: 740px) 88px, 128px",
}: {
    post: Post;
    thumbnail?: boolean;
    thumbnailSizes?: string;
}) {
    if (!(thumbnail ? post.thumbnail : post.cover)) return null;
    const kind = thumbnail ? "thumbnail" : "cover";
    const widths = thumbnail ? thumbnailWidths : headerWidths;
    const sizes = thumbnail
        ? thumbnailSizes
        : "(max-width: 740px) calc(100vw - 44px), min(728px, 100vw - 64px)";
    const srcSet = (format: (typeof formats)[number]) =>
        widths
            .map(
                (width) =>
                    `${coverPath(post.folder, width, format, kind)} ${width}w`,
            )
            .join(", ");
    return (
        <picture className="cover">
            <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
            <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
            <img
                alt=""
                width={1600}
                height={800}
                src={coverPath(post.folder, thumbnail ? 256 : 768, "jpg", kind)}
                srcSet={srcSet("jpg")}
                sizes={sizes}
                loading={thumbnail ? "lazy" : "eager"}
                fetchPriority={thumbnail ? "auto" : "high"}
            />
        </picture>
    );
}

export function DateLabel({ post }: { post: Post }) {
    if (!post.date) return <small>Coming soon</small>;
    return (
        <time dateTime={post.date}>
            {new Date(post.date).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
            })}
        </time>
    );
}
export function List({ items }: { items: Post[] }) {
    return (
        <div className="entries">
            {items.map((post) => (
                <Link
                    className={post.thumbnail ? undefined : "textOnly"}
                    key={post.slug}
                    href={`/blog/${post.slug}/`}
                >
                    <Cover post={post} thumbnail />
                    <DateLabel post={post} />
                    <span>
                        {post.draft && <b className="draft">Draft</b>}
                        {post.title}
                    </span>
                    <i aria-hidden>↗</i>
                </Link>
            ))}
        </div>
    );
}
export const tags = [...new Set(posts.flatMap((p) => p.tags))].sort();
export function Tags({ items = tags }: { items?: string[] }) {
    return (
        <div className="tags">
            {items.map((tag) => (
                <Link key={tag} href={`/blog/tags/${tagSlug(tag)}/`}>
                    #{tag}
                </Link>
            ))}
        </div>
    );
}
export function Index({
    title,
    items = posts,
}: {
    title: string;
    items?: Post[];
}) {
    const ideas = items.filter((post) => post.date === null);
    const dated = items.filter((post) => post.date !== null);
    return (
        <>
            <h1>{title}</h1>
            <Tags />
            {ideas.length > 0 && (
                <section>
                    <h2>Ideas</h2>
                    <div className="ideas">
                        {ideas.map((post) => (
                            <Link key={post.slug} href={`/blog/${post.slug}/`}>
                                <Cover
                                    post={post}
                                    thumbnail
                                    thumbnailSizes="80px"
                                />
                                {post.title}
                            </Link>
                        ))}
                    </div>
                </section>
            )}
            {ideas.length > 0 && dated.length > 0 && <h2>Posts</h2>}
            {dated.length > 0 && <List items={dated} />}
            <div className="more">
                <Link href="/blog/archive/">Archive</Link>
                <a href="/blog/rss.xml">RSS</a>
                <a href="/blog/atom.xml">Atom</a>
                <AuthorLinks />
            </div>
        </>
    );
}
