import ResponsiveImage from "./ResponsiveImage";
import { isValidElement, type ReactNode } from "react";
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
export const components = { pre: Pre, img: ResponsiveImage, ResponsiveImage };
