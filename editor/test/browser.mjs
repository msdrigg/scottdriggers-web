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
      await shot("article");
      await click("[data-mode=Source]");
      await click("[data-mode=Preview]");
      await click("[data-mode=Write]");
      assert.equal(await page.locator("#save").isDisabled(), true);
      await click(".back");
      await page.locator(".row").first().waitFor();
      await shot("list");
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
      assert.ok(
        await content.evaluate((el) => el.clientWidth > innerWidth * 0.88),
      );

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
        await page.evaluate(() => window.scrollBy(0, innerHeight * 0.7));
        await page.waitForTimeout(90);
      }
      await page.locator(".jsx-name").first().waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      await click("[data-mode=Preview]");
      await page.locator(".componentPreview").first().waitFor();
      assert.ok(
        !(await page.locator("article").innerText()).includes("import {"),
      );
      await page.evaluate(() => window.scrollTo(0, 0));
      await click("[data-mode=Source]");
      await page.locator(".js-keyword").first().waitFor();
      await shot("source");
      resume();
      hold = null;
      await click(".back");
      await click(".primary");
      await page.fill("#title", "Travel");
      await content.click();
      await page.keyboard.insertText(
        "A morning above the clouds.\n\n## At the summit\n\nThe **last mile** was the steepest.",
      );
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
      await page.locator('img[alt="Hiking in the Smokies"]').waitFor();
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
      await page.locator("details").waitFor();
      page.once("dialog", (dialog) => dialog.accept());
      await click("#notice button");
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
