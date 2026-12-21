import { fromMarkdown } from "mdast-util-from-markdown";
import { gfm } from "micromark-extension-gfm";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { mdxjs } from "micromark-extension-mdxjs";
import { mdxFromMarkdown } from "mdast-util-mdx";
import { toHast } from "mdast-util-to-hast";
import { toHtml } from "hast-util-to-html";

const markdown = { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] };
const mdx = {
  extensions: [gfm(), mdxjs()],
  mdastExtensions: [gfmFromMarkdown(), mdxFromMarkdown()],
};
const allowed = new Set(
  "a abbr article aside b blockquote br caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img kbd li mark ol p pre s samp section small span strong sub summary sup table tbody td tfoot th thead tr u ul".split(
    " ",
  ),
);
const text = (value) => ({ type: "text", value });
const element = (tagName, properties, children, position) => ({
  type: "element",
  tagName,
  properties,
  children,
  position,
});

// Inspect syntax only. Imports never load modules and props never execute.
function imageImports(tree) {
  const files = new Map();
  for (const node of tree.children) {
    if (node.type !== "mdxjsEsm") continue;
    for (const stmt of node.data.estree.body) {
      if (
        stmt.type !== "ImportDeclaration" ||
        !/^\.\/.*\.(png|jpe?g|webp|avif)$/i.test(stmt.source.value)
      )
        continue;
      for (const spec of stmt.specifiers)
        if (spec.type === "ImportDefaultSpecifier")
          files.set(spec.local.name, stmt.source.value);
    }
  }
  return files;
}
function handlers(files) {
  function jsx(state, node) {
    if (!node.name) return state.all(node);
    if (!allowed.has(node.name)) {
      const inline = node.type === "mdxJsxTextElement";
      const name = text("<" + node.name + " />");
      return element(
        inline ? "span" : "div",
        { className: ["componentPreview"] },
        inline
          ? [name]
          : [
              name,
              element("small", {}, [text("Component preview unavailable")]),
            ],
        node.position,
      );
    }
    const props = {};
    for (const attr of node.attributes) {
      if (attr.type !== "mdxJsxAttribute") continue;
      if (
        ["href", "src", "alt", "title"].includes(attr.name) &&
        typeof attr.value === "string"
      )
        props[attr.name] = attr.value;
      if (
        attr.name === "open" &&
        attr.value === null &&
        node.name === "details"
      )
        props.open = true;
      if (
        node.name === "img" &&
        attr.name === "src" &&
        attr.value?.type === "mdxJsxAttributeValueExpression"
      ) {
        const id = /^([\w$]+)(?:\.src)?$/.exec(attr.value.value.trim());
        if (id && files.has(id[1])) props.src = files.get(id[1]);
      }
    }
    return element(node.name, props, state.all(node), node.position);
  }
  function expression(state, node) {
    if (!node.value.trim() || /^\s*\/\*[\s\S]*\*\/\s*$/.test(node.value))
      return;
    return element("code", {}, [text("{" + node.value + "}")], node.position);
  }
  return {
    mdxjsEsm: () => undefined,
    mdxJsxFlowElement: jsx,
    mdxJsxTextElement: jsx,
    mdxTextExpression: expression,
    mdxFlowExpression: expression,
  };
}

// Mirror scripts/markdown.cjs: tag callout blockquotes by kind.
function callouts(node) {
  if (node.type === "blockquote") {
    const title = node.children[0];
    const strong = title?.children?.[0];
    const first = strong?.type === "strong" && strong.children[0];
    const match =
      first?.type === "text" && /^callout:(info|warning|note):/.exec(first.value);
    if (match) {
      first.value = first.value.slice(match[0].length);
      node.data = { hProperties: { className: ["callout", "callout-" + match[1]] } };
      title.data = { hProperties: { className: ["callout-title"] } };
    }
  }
  node.children?.forEach(callouts);
}

function prepare(node, resolve) {
  if (node.type === "element") {
    const props = node.properties;
    if (node.position) props.dataLine = node.position.start.line;
    if (node.tagName === "img") {
      const src = props.src && resolve(props.src);
      if (!src)
        return element("span", { dataLine: props.dataLine }, [
          text(props.alt || "Image unavailable"),
        ]);
      if (props.src.endsWith("#square")) props.className = ["square"];
      props.src = src;
    } else delete props.src;
    if (props.href) {
      if (node.tagName === "a" && /^https?:\/\//i.test(props.href)) {
        props.target = "_blank";
        props.rel = ["noopener", "noreferrer"];
      } else delete props.href;
    }
  }
  if (node.children)
    node.children = node.children.map((child) => prepare(child, resolve));
  return node;
}
export function render(body, resolve, isMdx) {
  // Match scripts/markdown.cjs callouts without moving subsequent line anchors.
  body = body.replace(
    /^:::(info|warning|note)[ \t]*(.*)\r?\n([\s\S]*?)^:::[ \t]*$/gm,
    (_, kind, title, content) =>
      "> **callout:" +
      kind +
      ":" +
      (title.trim() || kind[0].toUpperCase() + kind.slice(1)) +
      "**\n>\n" +
      content.replace(/\r?\n$/, "").replace(/^/gm, "> "),
  );
  let tree,
    warning = "";
  try {
    tree = fromMarkdown(body, isMdx ? mdx : markdown);
  } catch (error) {
    if (!isMdx) throw error;
    warning =
      "Incomplete MDX" +
      (error.line ? " on line " + error.line : "") +
      " · Showing Markdown";
    tree = fromMarkdown(body, markdown);
  }
  callouts(tree);
  const html = toHast(tree, {
    handlers: handlers(imageImports(tree)),
    allowDangerousHtml: false,
  });
  return { html: toHtml(prepare(html, resolve)), warning };
}
