import { tags, Index } from "@/components/Posts";
import { tagSlug, posts } from "@/lib/posts";
import { notFound } from "next/navigation";
export const dynamicParams = false;
export function generateStaticParams() {
    return tags.map((t) => ({ tag: tagSlug(t) }));
}
type Props = { params: Promise<{ tag: string }> };
export async function generateMetadata({ params }: Props) {
    return { title: "Posts tagged " + (await params).tag };
}
export default async function Page({ params }: Props) {
    const { tag } = await params;
    const name = tags.find((t) => tagSlug(t) === tag) ?? notFound();
    return (
        <Index
            title={"#" + name}
            items={posts.filter((p) => p.tags.includes(name))}
        />
    );
}
