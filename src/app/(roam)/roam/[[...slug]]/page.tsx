import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RoamMarkdown from "@/components/roam/RoamMarkdown";
import {
    defaultLocale,
    locales,
    parseSlug,
    paths,
    readPage,
    roamTitle,
    roamUrl,
} from "@/lib/roam/pages";
import { site } from "@/lib/posts";

type Props = { params: Promise<{ slug?: string[] }> };

export const dynamicParams = false;

export function generateStaticParams() {
    return locales.flatMap((locale) =>
        paths.map((path) => ({
            slug: roamUrl(locale, path).split("/").filter(Boolean).slice(1),
        })),
    );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale, path } = parseSlug((await params).slug);
    const page = readPage(locale, path);
    if (!page) return {};
    const title = page.title ? `${page.title} | ${roamTitle}` : roamTitle;
    const url = roamUrl(locale, path);
    const image = "/roam/img/screenshots.png";
    return {
        metadataBase: new URL(site),
        title,
        description: page.description,
        icons: { icon: "/roam/img/favicon.ico" },
        alternates: {
            canonical: url,
            languages: {
                ...Object.fromEntries(
                    locales.map((other) => [other, roamUrl(other, path)]),
                ),
                "x-default": roamUrl(defaultLocale, path),
            },
        },
        itunes: path === "" ? { appId: "6469834197" } : undefined,
        openGraph: {
            title,
            description: page.description,
            url,
            locale: locale.replace("-", "_"),
            images: image,
        },
        twitter: { card: "summary_large_image", images: image },
    };
}

export default async function RoamPage({ params }: Props) {
    const { locale, path } = parseSlug((await params).slug);
    const page = readPage(locale, path);
    if (!page) notFound();
    return (
        <article className="prose">
            <RoamMarkdown file={page.file} locale={locale} />
        </article>
    );
}
