import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preview } from "vite";
import { split } from "../post.js";

let respond;
const server = await preview({
  plugins: [
    {
      name: "test-blog",
      configurePreviewServer(server) {
        server.middlewares.use(async (req, res, next) => {
          res.setHeader("Referrer-Policy", "same-origin");
          if (!req.url.startsWith("/api/")) return next();
          if (req.method === "POST")
            assert.equal(req.headers.origin, base.slice(0, -1));
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const result = await respond(
            req.url,
            new Response(Buffer.concat(chunks), { headers: req.headers }),
          );
          res.writeHead(result.status || 200, {
            "Content-Type": result.path ? "image/webp" : "application/json",
          });
          res.end(
            result.path
              ? readFileSync(result.path)
              : JSON.stringify(result.json),
          );
        });
      },
    },
  ],
  preview: { host: "127.0.0.1", port: 4217, strictPort: true },
});
const base = "http://127.0.0.1:4217/";
try {
  for (const mobile of [false, true]) {
    const browser = mobile
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({ channel: "chrome" });
    try {
      const page = await browser.newPage({
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1280, height: 900 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      const errors = [];
      page.on("pageerror", (e) => {
        errors.push(e);
        console.error(e);
      });
      page.on("console", (m) => {
        if (m.type() === "error") console.log(m.text());
      });
      page.setDefaultTimeout(5000);
      const folder = "2026-09-08-inflight-wifi-cors-preflight";
      const source = readFileSync("../blog/" + folder + "/index.md", "utf8");
      let blog = {
        posts: [
          {
            source,
            folder,
            title: split(source).data.title,
            revision: "r1",
            date: "2026-09-08",
            filename: "index.md",
          },
        ],
        head: "abc",
      };
      const mdx = "2020-04-04-double-pendulum-visualization";
      const demo = readFileSync("../blog/" + mdx + "/index.mdx", "utf8");
      blog.posts.push({
        folder: mdx,
        filename: "index.mdx",
        title: split(demo).data.title,
        source: demo,
        revision: "m1",
        date: "2020-04-04",
      });
      for (const [title, date] of [
        ["A note", null],
        ["December draft", "2026-12-19"],
        ["January draft", "2027-01-01"],
      ]) {
        blog.posts.push({
          title,
          date,
          draft: true,
          folder: (date || "draft") + "-draft",
          revision: "draft",
          filename: "index.md",
          source:
            "---\ntitle: " +
            title +
            "\ndraft: true\n---\n\n## A heading\n\nThis **bold** line should stay put.\n\nThe next paragraph.",
        });
      }
      let hold;
      let failure = 0,
        pending = false,
        saves = 0;
      respond = async (url, req) => {
        if (url.endsWith("/posts")) {
          if (hold) await hold;
          return { json: blog };
        }
        if (url.endsWith("/photo"))
          return { path: "../public/img/scott-hiking.webp" };
        saves++;
        if (failure)
          return { status: failure, json: { message: "Simulated failure" } };
        const form = await req.formData();
        const input = JSON.parse(form.get("post"));
        const post = {
          source: input.source,
          folder: input.publish
            ? "2026-12-15-travel"
            : input.folder || "draft-travel",
          draft: !input.publish,
          revision: "r" + saves,
          title: split(input.source).data.title,
          filename: "index.md",
        };
        if (!input.folder && input.source.includes("assets/"))
          assert.equal([...form.keys()].length, 2);
        blog = { posts: [post], head: "def" };
        if (pending) await new Promise((r) => setTimeout(r, 650));
        return { json: { post, head: blog.head } };
      };
      const click = (s) => page.locator(s).click();
      const shot = (name) =>
        page.screenshot({
          path: "/tmp/editor-" + name + (mobile ? "-phone" : "-wide") + ".png",
        });
      const content = page.locator(".cm-content");
      await page.goto(base + "?post=" + folder);
      await content.waitFor();
      async function checkWidth(...selectors) {
        const bar = await page.locator(".writing header").boundingBox();
        const split = (await page.locator("main.split").count()) > 0;
        const columns = await page.locator("#panes").boundingBox();
        for (const layout of [
          columns,
          await page.locator("footer").boundingBox(),
        ]) {
          assert.ok(
            Math.abs(layout.x - bar.x) < 1 &&
              Math.abs(layout.width - bar.width) < 1,
          );
        }
        if (split) {
          const pane = await page.locator("#reader").boundingBox();
          assert.ok(
            Math.abs(bar.width + 2 * bar.x - page.viewportSize().width) < 1 &&
              Math.abs(pane.width - bar.width / 2) < 1,
          );
          assert.ok(Math.abs(pane.x - bar.x - bar.width / 2) < 1);
        }
        for (const selector of selectors) {
          const box = await page.locator(selector).boundingBox();
          assert.ok(
            Math.abs(box.x - bar.x) < 1 &&
              Math.abs(box.width - (split ? bar.width / 2 : bar.width)) <
                (split ? 60 : 1),
            selector + " follows the pane width",
          );
        }
      }
      const scrollPos = (id) => page.locator(id).evaluate((el) => el.scrollTop);
      const scrollTo = async (id, y) => {
        await page.locator(id).evaluate((el, y) => (el.scrollTop = y), y);
        await page.waitForTimeout(200);
      };
      async function checkScroll() {
        await scrollTo("#editScroll", 800);
        assert.ok((await scrollPos("#readScroll")) > 250);
        await shot("scroll");
        await scrollTo("#readScroll", 170);
        const synced = await scrollPos("#editScroll");
        assert.ok(synced > 0 && synced < 700);
        await page.waitForTimeout(120);
        assert.equal(await scrollPos("#editScroll"), synced);
        await scrollTo("#editScroll", 0);
      }
      await checkWidth("#title", "#tools", ".cm-content");
      if (!mobile) {
        await page.locator("article h2").first().waitFor();
        const firstPara = await page.locator("article p").first().boundingBox();
        const firstLine = await page
          .locator(".cm-line:not(.empty)")
          .first()
          .boundingBox();
        assert.ok(
          Math.abs(firstPara.y - firstLine.y) < 3,
          "opening paragraphs align",
        );
        await click("#settings");
        await shot("details");
        const pane = await page.locator("#editScroll").boundingBox();
        const title = await page.locator("#title").boundingBox();
        for (const selector of ["#tags", "#slug", "#description"]) {
          const field = page.locator(selector);
          await field.focus();
          const box = await field.boundingBox();
          const ring = await field.evaluate((el) => {
            const style = getComputedStyle(el);
            return (
              parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
            );
          });
          assert.ok(box.x - ring >= pane.x, selector + " focus ring fits");
          if (selector !== "#slug") assert.equal(box.x, title.x);
        }
        await click("#settings");
        await checkScroll();
        await scrollTo("#editScroll", 1250);
        const before = await scrollPos("#readScroll");
        for (const name of ["Source", "Write"]) {
          await click("[data-mode=" + name + "]");
          await page.waitForTimeout(250);
          const after = await scrollPos("#readScroll");
          assert.ok(
            Math.abs(before - after) < 5,
            "preview stays at " +
              before +
              " when switching to " +
              name +
              ", got " +
              after,
          );
        }
        await click("[data-mode=Preview]");
        assert.ok(await page.evaluate(() => scrollY > 250));
        await click("[data-mode=Write]");
        await page.waitForTimeout(200);
        assert.ok(Math.abs(before - (await scrollPos("#readScroll"))) < 100);
        await scrollTo("#editScroll", 0);
        await page.setViewportSize({ width: 1000, height: 740 });
        await checkWidth("#title", "#tools", ".cm-content");
        await shot("laptop");
        await page.setViewportSize({ width: 960, height: 740 });
        await page.locator("#reader").waitFor({ state: "hidden" });
        assert.equal(await page.locator("#reader").isVisible(), false);
        await page.setViewportSize({ width: 1800, height: 900 });
        await page.locator("main.split").waitFor();
        await checkWidth("#title", "#tools", ".cm-content");
        await shot("large");
        await scrollTo("#readScroll", 100000);
        assert.ok(
          await page
            .locator("#editScroll")
            .evaluate(
              (el) => el.scrollHeight - el.clientHeight - el.scrollTop < 2,
            ),
        );
        await scrollTo("#readScroll", 0);
        await page.setViewportSize({ width: 1280, height: 900 });
      } else assert.equal(await page.locator("#reader").isVisible(), false);
      await shot("article");
      await click("[data-mode=Source]");
      await checkWidth("#yaml", "#tools", ".cm-content");
      if (!mobile) await checkScroll();
      await click("[data-mode=Preview]");
      await checkWidth("#previewTitle", "article");
      const writingBounds = await page.locator("article").boundingBox();
      await click("[data-mode=Write]");
      assert.equal(await page.locator("#save").isDisabled(), true);
      await click(".back");
      await page.locator(".row").first().waitFor();
      const row = page.locator(".row").first();
      assert.match(await row.innerText(), /January draft/);
      assert.equal(await row.locator("time").innerText(), "Jan 1, 2027");
      assert.match(
        await page.locator(".row").nth(1).innerText(),
        /December draft/,
      );
      assert.match(await page.locator(".row").nth(2).innerText(), /Undated/);
      if (!mobile) {
        await row.hover();
        assert.equal(
          await row.evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgba(0, 0, 0, 0)",
        );
      }
      const header = await page.locator(".library header").boundingBox();
      assert.equal(header.x, writingBounds.x);
      assert.equal(header.width, writingBounds.width);
      const brand = await page.locator(".library header a").boundingBox();
      for (const selector of ["h1", "h2", ".row", ".row > span"]) {
        const bounds = await page
          .locator(".library " + selector)
          .first()
          .boundingBox();
        assert.equal(
          bounds.x,
          brand.x,
          selector + " aligns with the site name",
        );
        if (selector === "h2" || selector === ".row")
          assert.equal(
            bounds.width,
            header.width,
            selector + " fills the header width",
          );
      }
      await shot("list");
      await row.click();
      await content.waitFor();
      assert.equal(await page.locator("#postDate").innerText(), "Jan 1, 2027");
      await click("#publish");
      assert.equal(await page.inputValue("#date"), "2027-01-01");
      await click("#cancel");
      const geometry = () =>
        page
          .locator(".cm-line")
          .evaluateAll((lines) =>
            lines.map((el) => [el.offsetTop, el.offsetHeight, el.textContent]),
          );
      const baseline = await geometry();
      const bold = content.getByText("bold", { exact: true });
      await bold.click();
      assert.equal(
        await bold.evaluate((el) => getComputedStyle(el).fontWeight),
        "700",
      );
      assert.match(await content.innerText(), /\*\*bold\*\*/);
      assert.deepEqual(await geometry(), baseline);
      await click(".cm-line.heading");
      assert.deepEqual(await geometry(), baseline);
      await page.keyboard.insertText("temporary");
      await page.reload();
      await content.waitFor();
      await click("#notice button");
      await shot("discard");
      await click(".decision [value=cancel]");
      assert.match(await content.innerText(), /temporary/);
      await click("#notice button");
      await Promise.all([
        page.waitForNavigation(),
        click(".decision [value=accept]"),
      ]);
      await content.waitFor();
      assert.doesNotMatch(await content.innerText(), /temporary/);
      await click(".back");
      await row.waitFor();
      let resume;
      hold = new Promise((resolve) => {
        resume = resolve;
      });
      const started = performance.now();
      await page.goto(base + "?post=" + mdx, { waitUntil: "domcontentloaded" });
      await content.waitFor();
      console.log(
        "Cached MDX visible while GitHub is blocked",
        Math.round(performance.now() - started),
        "ms",
      );
      await page.locator(".js-keyword").first().waitFor();
      await shot("mdx");
      await checkWidth("#title", "#tools", ".cm-content");

      assert.equal(
        await page
          .locator(".js-keyword")
          .first()
          .evaluate((el) => getComputedStyle(el).color),
        "rgb(219, 179, 255)",
      );
      for (
        let i = 0;
        i < 8 && !(await page.locator(".jsx-name").count());
        i++
      ) {
        await page.evaluate(() =>
          (document.querySelector(".split #editScroll") || window).scrollBy(
            0,
            innerHeight * 0.7,
          ),
        );
        await page.waitForTimeout(90);
      }
      await page.locator(".jsx-name").first().waitFor();
      await page.evaluate(() =>
        (document.querySelector(".split #editScroll") || window).scrollTo(0, 0),
      );
      await click("[data-mode=Preview]");
      await page.locator(".componentPreview").first().waitFor();
      assert.ok(
        !(await page.locator("article").innerText()).includes("import {"),
      );
      await page.evaluate(() =>
        (document.querySelector(".split #editScroll") || window).scrollTo(0, 0),
      );
      await click("[data-mode=Source]");
      await page.locator(".js-keyword").first().waitFor();
      await shot("source");
      if (!mobile) {
        await page.fill("#yaml", "---\ntitle: Another demo\n---\n");
        await page.getByRole("heading", { name: "Another demo" }).waitFor();
        await content.focus();
        await page.keyboard.press("Meta+a");
        await page.keyboard.insertText(
          'import NewDemo from "./NewDemo"\n\n<NewDemo',
        );
        await page.locator("#previewWarning").waitFor();
        await page.keyboard.insertText(
          " />\n\n<details><summary>Extra</summary>Okay</details>",
        );
        await page
          .locator("article .componentPreview")
          .filter({ hasText: "NewDemo" })
          .waitFor();
        await page.locator("article summary").waitFor();
        assert.equal(await page.locator("#previewWarning").isVisible(), false);
        await shot("component");
      }
      resume();
      hold = null;
      await click(".back");
      await click(".primary");
      await page.fill("#title", "Travel");
      await content.click();
      await page.keyboard.insertText(
        "A morning above the clouds.\n\n## At the summit\n\nThe **last mile** was the steepest.",
      );
      if (!mobile) {
        await page.locator("article strong").waitFor();
        assert.equal(await page.locator("#previewTitle").innerText(), "Travel");
        assert.equal(
          await content.evaluate((el) => el === document.activeElement),
          true,
        );
      }
      await page.reload();
      await content.waitFor();
      assert.match(await content.innerText(), /steepest/);
      await click("[data-mode=Preview]");
      assert.equal(
        await page.locator("article strong").textContent(),
        "last mile",
      );
      await click("[data-mode=Write]");
      await content.press("Control+End");
      await page.locator("#file").setInputFiles({
        name: "photo.png",
        mimeType: "image/png",
        buffer: Buffer.from("test"),
      });
      await page.locator(".inlinePhoto").waitFor();
      await page.reload();
      await page.locator(".inlinePhoto").waitFor();
      await shot("photo");
      await click(".inlinePhoto");
      await page.fill("#alt", "Hiking in the Smokies");
      await click("#square");
      await click("#apply");
      await page.locator('.inlinePhoto[alt="Hiking in the Smokies"]').waitFor();
      if (!mobile)
        await page
          .locator('article img.square[alt="Hiking in the Smokies"]')
          .waitFor();
      if (!mobile) {
        await page.evaluate(() =>
          navigator.serviceWorker.ready.then(() => true),
        );
        await page.context().setOffline(true);
        await page.reload();
        await content.waitFor();
        await page.getByText(/Offline ·/).waitFor();
        await page.context().setOffline(false);
      }
      failure = 503;
      await click("#save");
      await page.getByText("Retry save").waitFor();
      failure = 0;
      await click("#notice button");
      await page.waitForURL(/draft-travel/);
      await content.waitFor();
      await content.click();
      await page.keyboard.insertText(" more ");
      failure = 409;
      await click("#save");
      await page.getByText("Compare", { exact: true }).click();
      await page.locator(".workspace > details").waitFor();
      await click("#notice button");
      await click(".decision [value=accept]");
      await page.getByText("Review your changes and save.").waitFor();
      failure = 0;
      pending = true;
      await click("#save");
      await content.click();
      await page.keyboard.insertText(" extra ");
      await page.waitForTimeout(900);
      assert.equal(await page.locator("#save").isEnabled(), true);
      await page.reload();
      await content.waitFor();
      assert.match(await content.innerText(), /extra/);
      await click("#publish");
      await click("#cancel");
      await click("#publish");
      await click("#confirm");
      await page.waitForURL(/2026-12-15-travel/);
      await content.waitFor();
      assert.equal(await page.locator("#publish").isHidden(), true);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      assert.deepEqual(errors, []);
      console.log(mobile ? "WebKit mobile passed" : "Chromium desktop passed");
    } catch (e) {
      for (const c of browser.contexts())
        for (const p of c.pages())
          await p.screenshot({ path: "/tmp/editor-error.png" });
      throw e;
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
