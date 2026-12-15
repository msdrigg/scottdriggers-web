import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { split } from "../post.js";
import { render } from "../preview.js";

test("preview parses all existing posts", () => {
  for (const folder of readdirSync("../blog")) {
    for (const filename of ["index.md", "index.mdx"]) {
      const path = "../blog/" + folder + "/" + filename;
      if (!existsSync(path)) continue;
      const { body } = split(readFileSync(path, "utf8"));
      const result = render(body, (url) => url, filename === "index.mdx");
      assert.equal(result.warning, "", path);
    }
  }
});

test("MDX preview resolves image imports and renders HTML without running post code", () => {
  const body = [
    'import Chart from "./Chart"',
    'import picture from "./assets/shot.png"',
    "",
    '<img src={picture.src} alt="Example" onError={doSomething} />',
    "",
    "<Chart value={doSomething()} />",
    "",
    "<details open><summary>More</summary>Hello</details>",
    "",
    "<script>doSomething()</script>",
    "",
    '<a href="javascript:doSomething()" style={{display:"none"}}>link</a>',
    "",
    "[other](javascript:doSomething)",
  ].join("\n");
  const { html, warning } = render(
    body,
    (url) => (url === "./assets/shot.png" ? "blob:shot" : ""),
    true,
  );
  assert.equal(warning, "");
  assert.match(html, /<img src="blob:shot".*data-line="4"/);
  assert.match(html, /componentPreview.*Chart/);
  assert.match(html, /<details open/);
  assert.match(html, /<summary[^>]*>More/);
  assert.doesNotMatch(
    html,
    /import |<script|onerror|style=|doSomething|javascript:/i,
  );
});

test("Markdown keeps callout source lines, square corners and literal code examples", () => {
  const { html } = render(
    ":::note Title\nBody\n:::\n\n![photo](photo.png#square)\n\n~~~jsx\n<Chart />\n~~~",
    () => "blob:photo",
    false,
  );
  assert.match(html, /<blockquote/);
  assert.match(html, /<img[^>]+data-line="5"[^>]+class="square"/);
  assert.match(html, /language-jsx/);
  assert.doesNotMatch(html, /componentPreview/);
});

test("preview recovers while JSX is incomplete", () => {
  const { warning, html } = render(
    "Some **writing**\n\n<Chart",
    () => "",
    true,
  );
  assert.match(warning, /Incomplete MDX/);
  assert.match(html, /<strong[^>]*>writing/);
});
