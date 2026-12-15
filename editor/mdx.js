import { parseMixed } from "@lezer/common";
import { jsxLanguage, tsxLanguage } from "@codemirror/lang-javascript";

// Keep Markdown as the outer language. Only switch to JSX for a module
// declaration, a standalone component or an expression, never prose or fences.
const moduleLine =
  /^(?:import\s+(?=[\w*{"'])|export\s+(?:default|const|let|var|function|class|\{))/;
const jsxLine = /^<\/?[a-zA-Z][\w.:-]*(?:\s|\/?>)/;
export const mdxBlocks = {
  defineNodes: [{ name: "MdxBlock", block: true }],
  parseBlock: [
    {
      name: "MdxBlock",
      before: "HTMLBlock",
      parse(cx, line) {
        const start = cx.lineStart + line.pos;
        const first = line.text.slice(line.pos);
        const module = moduleLine.test(first);
        const jsx = jsxLine.test(first);
        if (!module && !jsx && !first.startsWith("{")) return false;
        let end;
        do {
          const text = line.text.trimEnd();
          end = cx.lineStart + line.text.length;
          const more = module
            ? /[,{(]$/.test(text) ||
              (first.startsWith("import {") && !/\bfrom\s*['"]/.test(text))
            : jsx
              ? !text.includes(">")
              : !text.endsWith("}");
          if (!cx.nextLine() || !more) break;
        } while (line.text.trim());
        cx.addElement(cx.elt("MdxBlock", start, end));
        return true;
      },
    },
  ],
  wrap: parseMixed((node) =>
    node.name === "MdxBlock" ? { parser: jsxLanguage.parser } : null,
  ),
};
export function codeLanguage(info) {
  const lang = info.split(/\s+/)[0].toLowerCase();
  return /^(javascript|js|jsx|mjs|cjs)$/.test(lang)
    ? jsxLanguage
    : /^(typescript|ts|tsx)$/.test(lang)
      ? tsxLanguage
      : null;
}
