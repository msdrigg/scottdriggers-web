import Link from "next/link";
import ResponsiveImage from "./ResponsiveImage";
import { isValidElement, type ComponentProps, type ReactNode } from "react";
import { codeToHtml, bundledLanguages } from "shiki";
import Diagram from "./Diagram";

async function Pre({ children }: { children?: ReactNode }) {
    if (!isValidElement<{ className?: string; children: string }>(children))
        return <pre>{children}</pre>;
    const lang = children.props.className?.replace("language-", "") || "text";
    const text = children.props.children || "";
    if (lang === "mermaid") return <Diagram source={text} />;
    const html = await codeToHtml(text.trimEnd(), {
        lang: lang in bundledLanguages ? lang : "text",
        theme: "github-dark",
    });
    return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

function MarkdownLink({ href, ...props }: ComponentProps<"a">) {
    if (href === "/blog" || (href?.startsWith("/blog/") && href.endsWith("/")))
        return <Link href={href} {...props} />;
    return <a href={href} {...props} />;
}

export const components = {
    a: MarkdownLink,
    pre: Pre,
    img: ResponsiveImage,
    ResponsiveImage,
};
