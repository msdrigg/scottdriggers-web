import { readFileSync } from "node:fs";
import { posix } from "node:path";
import * as runtime from "react/jsx-runtime";
import type { ComponentProps } from "react";
import { evaluate } from "@mdx-js/mdx";
import type { MDXComponents } from "mdx/types";
import type { Root } from "mdast";
import Slugger from "github-slugger";
import Link from "next/link";
import matter from "gray-matter";
import gfm from "remark-gfm";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import { pageFile, roamUrl } from "@/lib/roam/pages";
import AutoClicker from "./AutoClicker";
import GuideStep from "./GuideStep";
import Overview from "./Overview";
import TipGrid from "./TipGrid";

const HEADING_ID = /\s*\{#([\w-]+)\}\s*$/;

/** Turn a docs link such as "/coffee" into this language's page. */
function localLink(locale: string, href: string) {
    if (!/^\/(?!\/)/.test(href)) return href;
    const [, path, suffix] = href.match(/^\/([^?#]*)(.*)$/)!;
    return roamUrl(locale, path.replace(/\/$/, "")) + suffix;
}

/** Name headings after their text, unless they end in an explicit {#id}. */
function headingIds() {
    return (tree: Root) => {
        const slugger = new Slugger();
        visit(tree, "heading", (node) => {
            const last = node.children.at(-1);
            const id = last?.type === "text" && last.value.match(HEADING_ID);
            if (id) last.value = last.value.replace(HEADING_ID, "");
            node.data = {
                hProperties: { id: id ? id[1] : slugger.slug(toString(node)) },
            };
        });
    };
}

/** Render a page of Roam's docs, given its path within one language. */
export default async function RoamMarkdown({
    file,
    locale,
}: {
    file: string;
    locale: string;
}) {
    const path = pageFile(locale, file);
    const source = matter(readFileSync(path, "utf8")).content;
    const { default: Content } = await evaluate(
        {
            // MDX would read an unescaped {#id} as an expression.
            value: source.replace(/^(#+ .*)\{(#[\w-]+\})\s*$/gm, "$1\\{$2"),
            path,
        },
        { ...runtime, format: "mdx", remarkPlugins: [gfm, headingIds] },
    );
    const components: MDXComponents = {
        a: ({ href = "", ...props }: ComponentProps<"a">) => {
            const url = localLink(locale, href);
            return url.startsWith("/") ? (
                <Link href={url} {...props} />
            ) : (
                <a href={url} {...props} />
            );
        },
        AutoClicker,
        GuideStep,
        TipGrid,
        Overview: (props: Omit<ComponentProps<typeof Overview>, "locale">) => (
            <Overview locale={locale} {...props} />
        ),
        Include: (props: { file: string }) => (
            <RoamMarkdown
                file={posix.join(posix.dirname(file), props.file)}
                locale={locale}
            />
        ),
    };
    return <Content components={components} />;
}
