import Link from "next/link";

export const metadata = { alternates: { canonical: null } };

export default function Missing() {
    return (
        <>
            <h1>Page not found</h1>
            <Link href="/blog/">Browse the blog →</Link>
        </>
    );
}
