import Link from "next/link";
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
    mobileThumbnailWidth = 88,
}: {
    post: Post;
    thumbnail?: boolean;
    mobileThumbnailWidth?: number;
}) {
    if (!(thumbnail ? post.thumbnail : post.cover)) return null;
    const kind = thumbnail ? "thumbnail" : "cover";
    const widths = thumbnail ? thumbnailWidths : headerWidths;
    const sizes = thumbnail
        ? `(max-width: 740px) ${mobileThumbnailWidth}px, 128px`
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
    return (
        <>
            <h1>{title}</h1>
            <Tags />
            <List items={items} />
            <div className="more">
                <Link href="/blog/archive/">Archive</Link>
                <a href="/blog/rss.xml">RSS</a>
                <a href="/blog/atom.xml">Atom</a>
            </div>
        </>
    );
}
