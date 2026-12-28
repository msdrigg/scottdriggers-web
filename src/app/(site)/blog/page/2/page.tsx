import { Index } from "@/components/Posts";
import { posts } from "@/lib/posts";
export const metadata = { title: "Older posts" };
export default function Page() {
    return <Index title="Older posts" items={posts.slice(10)} />;
}
