import { createProcessor } from "@mdx-js/mdx";
import gfm from "remark-gfm";

export function parsePost(content: string, filename: string) {
    const parser = createProcessor({
        format: filename.endsWith(".mdx") ? "mdx" : "md",
        remarkPlugins: [gfm],
    });
    return parser.parse(
        content.replace(/^:::(\w+)?(.*)$/gm, (_, kind, title) =>
            kind ? `**${title.trim() || kind}**\n` : "",
        ),
    );
}
