import { posts } from "@/lib/posts";

export const dynamic = "force-static";

// Cloudflare reads this file from the root of the static export.
export function GET() {
    const rules = posts.flatMap(({ slug, shortUrl, draft }) => {
        if (!shortUrl || draft) return [];
        const target = `/blog/${slug}/`;
        return [
            `/blog/${shortUrl} ${target} 301`,
            `/blog/${shortUrl}/ ${target} 301`,
        ];
    });
    rules.push("/roam/sitemap.xml /sitemap.xml 301");
    const repo = "https://github.com/msdrigg/swift-appclipcode";
    rules.push(`/appclipcode ${repo} 301`, `/appclipcode/ ${repo} 301`);
    return new Response(rules.join("\n") + "\n");
}
