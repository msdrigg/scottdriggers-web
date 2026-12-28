import Link from "next/link";
import Layout, { metadata as site } from "./(site)/layout";

export const metadata = {
    ...site,
    title: "Page not found · Scott Driggers",
    alternates: { canonical: null },
};

// The site and Roam have separate root layouts, so Next has no shared one to
// wrap an ordinary not-found page.
export default function Missing() {
    return (
        <Layout>
            <h1>Page not found</h1>
            <Link href="/blog/">Browse the blog →</Link>
        </Layout>
    );
}
