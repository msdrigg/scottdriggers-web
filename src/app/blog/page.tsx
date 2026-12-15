import { AuthorLinks } from "@/components/AuthorLinks";
import { Index } from "@/components/Posts";
export const metadata = { title: "Blog" };
export default function Page() {
    return (
        <>
            <AuthorLinks />
            <Index title="Blog" />
        </>
    );
}
