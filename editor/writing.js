import {
  EditorView,
  Decoration,
  WidgetType,
  placeholder,
  keymap,
} from "@codemirror/view";
import { EditorState, StateField, Compartment } from "@codemirror/state";
import {
  history,
  historyKeymap,
  defaultKeymap,
  undo,
  redo,
} from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { GFM } from "@lezer/markdown";
import {
  syntaxTree,
  syntaxHighlighting,
  HighlightStyle,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { mdxBlocks, codeLanguage, previewMdx } from "./mdx.js";
import MarkdownIt from "markdown-it";

class Photo extends WidgetType {
  constructor(src, alt, position) {
    super();
    this.src = src;
    this.position = position;
    this.alt = alt;
  }
  eq(other) {
    return (
      this.position === other.position &&
      this.src === other.src &&
      this.alt === other.alt
    );
  }
  toDOM(view) {
    const img = document.createElement("img");
    img.src = this.src;
    img.title = "Edit photo";
    img.setAttribute("role", "button");
    img.tabIndex = 0;
    img.onclick = () =>
      view.dom.dispatchEvent(
        new CustomEvent("photoedit", { detail: this.position, bubbles: true }),
      );
    img.onkeydown = (e) => {
      if (e.key === "Enter") img.click();
    };
    img.alt = this.alt;
    img.className = "inlinePhoto";
    img.onload = () => view.requestMeasure();
    return img;
  }
}
const codeLines = EditorView.decorations.compute(["doc"], (state) => {
  const marks = [];
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === "Script" || node.name === "FencedCode") {
        const last = state.doc.lineAt(node.to).number;
        for (let i = state.doc.lineAt(node.from).number; i <= last; i++) {
          marks.push(
            Decoration.line({ class: "codeLine" }).range(
              state.doc.line(i).from,
            ),
          );
        }
        return false;
      }
    },
  });
  return Decoration.set(marks, true);
});
function live(resolve) {
  function decorate(state) {
    const marks = [];
    const { from, to } = state.selection.main;
    for (let i = 1; i <= state.doc.lines; i++) {
      const line = state.doc.line(i);
      if (line.length === 0)
        marks.push(Decoration.line({ class: "empty" }).range(line.from));
      if (
        /^(?:<!--\s*truncate\s*-->|\{\/\*\s*truncate\s*\*\/\})$/.test(line.text)
      )
        marks.push(Decoration.line({ class: "marker" }).range(line.from));
    }
    syntaxTree(state).iterate({
      enter(node) {
        const line = state.doc.lineAt(node.from);
        const active = from <= state.doc.lineAt(node.to).to && to >= line.from;
        if (node.name === "Image") {
          const match = /^!\[([^\]]*)\]\(([^ )]+)\)$/.exec(
            state.sliceDoc(node.from, node.to),
          );
          const src = match && resolve(match[2]);
          if (src && node.from === line.from && node.to === line.to) {
            const widget = new Photo(src, match[1], node.from);
            if (!active)
              marks.push(
                Decoration.replace({ widget, block: true }).range(
                  node.from,
                  node.to,
                ),
              );
            else
              marks.push(
                Decoration.widget({ widget, block: true, side: 1 }).range(
                  node.to,
                ),
              );
          }
        }
        if (/^ATXHeading/.test(node.name)) {
          marks.push(Decoration.line({ class: "heading" }).range(line.from));
        }
        if (
          !active &&
          /^(HeaderMark|EmphasisMark|CodeMark|StrikethroughMark)$/.test(
            node.name,
          )
        ) {
          marks.push(
            Decoration.replace({}).range(
              node.from,
              node.to +
                (node.name === "HeaderMark" &&
                state.sliceDoc(node.to, node.to + 1) === " "
                  ? 1
                  : 0),
            ),
          );
        }
      },
    });
    return Decoration.set(marks, true);
  }
  return StateField.define({
    create: decorate,
    update(value, t) {
      return t.docChanged ||
        t.selection ||
        syntaxTree(t.startState) !== syntaxTree(t.state)
        ? decorate(t.state)
        : value;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
}

export function writer(
  parent,
  doc,
  resolve,
  changed,
  paste,
  save,
  mdx = false,
) {
  const style = new Compartment();
  const writing = [
    live(resolve),
    EditorView.contentAttributes.of({
      spellcheck: "true",
      autocapitalize: "sentences",
    }),
  ];
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        history(),
        codeLines,
        markdown({
          extensions: mdx ? [GFM, mdxBlocks] : GFM,
          codeLanguages: codeLanguage,
        }),
        syntaxHighlighting(
          HighlightStyle.define([
            {
              tag: [tags.link, tags.url, tags.labelName],
              color: "#98c0ff",
            },
            {
              tag: [tags.comment, tags.meta, tags.processingInstruction],
              color: "#a1aec1",
            },
            {
              tag: [tags.string, tags.monospace],
              color: "#9ddabb",
              fontFamily: "var(--mono)",
              fontSize: ".92em",
            },
            { tag: tags.keyword, class: "js-keyword" },
            { tag: [tags.name, tags.variableName], color: "#9ccfff" },
            { tag: tags.tagName, class: "jsx-name" },
            { tag: [tags.attributeName, tags.propertyName], color: "#ffc184" },
            { tag: [tags.bool, tags.number, tags.null], color: "#f4a8bc" },
            { tag: tags.attributeValue, color: "#a8dfb6" },
            {
              tag: [tags.angleBracket, tags.brace, tags.operator],
              color: "#adbbd3",
            },
            { tag: tags.strong, fontWeight: "700" },
            { tag: tags.emphasis, fontStyle: "italic" },
            { tag: tags.strikethrough, textDecoration: "line-through" },
          ]),
        ),
        EditorView.lineWrapping,
        EditorView.darkTheme.of(true),
        placeholder("Start writing…"),
        style.of(writing),
        keymap.of([
          {
            key: "Mod-s",
            run: () => {
              save();
              return true;
            },
          },
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.domEventHandlers({
          paste(event) {
            const image = event.clipboardData?.files[0];
            if (!image?.type.startsWith("image/")) return false;
            paste(image);
            return true;
          },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changed(view.state.doc.toString());
        }),
      ],
    }),
  });
  function insert(before, after = "", fallback = "") {
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to) || fallback;
    const anchor = from + before.length;
    view.dispatch({
      changes: { from, to, insert: before + selected + after },
      selection: { anchor, head: anchor + selected.length },
      scrollIntoView: true,
    });
    view.focus();
  }
  return {
    view,
    insert,
    mode(source) {
      view.dispatch({ effects: style.reconfigure(source ? [] : writing) });
      view.requestMeasure();
    },
    commands: {
      bold: () => insert("**", "**", "bold"),
      italic: () => insert("*", "*", "italic"),
      link: () => insert("[", "](https://)", "link"),
      code: () => insert("`", "`", "code"),
      heading: () => {
        const pos = view.state.doc.lineAt(view.state.selection.main.from).from;
        view.dispatch({ changes: { from: pos, insert: "## " } });
        view.focus();
      },
      undo: () => {
        undo(view);
        view.focus();
      },
      redo: () => {
        redo(view);
        view.focus();
      },
    },
  };
}
export function preview(body, resolve, mdx = false) {
  const md = new MarkdownIt({ html: false });
  if (mdx) previewMdx(md);
  md.renderer.rules.image = (tokens, i) => {
    const t = tokens[i],
      url = resolve(t.attrGet("src"));
    return url
      ? '<img src="' +
          md.utils.escapeHtml(url) +
          '" alt="' +
          md.utils.escapeHtml(t.content) +
          '">'
      : md.utils.escapeHtml(t.content);
  };
  return md.render(
    body.replace(
      /^(?:<!--\s*truncate\s*-->|\{\/\*\s*truncate\s*\*\/\})$/gm,
      "",
    ),
  );
}
