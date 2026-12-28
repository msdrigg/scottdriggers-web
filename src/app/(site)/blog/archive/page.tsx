import { List } from "@/components/Posts";
import { posts } from "@/lib/posts";
export const metadata = { title: "Archive" };
export default function Archive() {
    const groups = Map.groupBy(posts, (post) =>
        post.draft ? "Drafts" : post.date?.slice(0, 4),
    );
    return (
        <>
            <h1>Archive</h1>
            {[...groups].map(([year, items]) => (
                <section key={year}>
                    <h2>{year}</h2>
                    <List items={items} />
                </section>
            ))}
        </>
    );
}
